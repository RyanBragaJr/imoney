from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Response, status
from sqlalchemy import func, select

from app.dependencias import Sessao, UsuarioAtual
from app.financas import limite_usado, mes_da_fatura, resumo_da_fatura, somar_meses
from app.models import Cartao, Conta, PagamentoFatura, Transacao, Usuario
from app.schemas import (
    CartaoAtualizar,
    CartaoCriar,
    CartaoSaida,
    FaturaDetalhe,
    FaturaResumo,
    PagamentoCriar,
    TransacaoSaida,
)

router = APIRouter(prefix="/cartoes", tags=["Cartões"])

MesDaFatura = Annotated[str, Path(pattern=r"^\d{4}-(0[1-9]|1[0-2])$", description="Mês do vencimento, AAAA-MM")]


def buscar_ou_404(sessao: Sessao, usuario: Usuario, cartao_id: int) -> Cartao:
    cartao = sessao.get(Cartao, cartao_id)
    if cartao is None or cartao.usuario_id != usuario.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cartão não encontrado")
    return cartao


def garantir_nome_livre(sessao: Sessao, usuario: Usuario, nome: str, ignorar_id: int | None = None) -> None:
    consulta = select(Cartao).where(Cartao.usuario_id == usuario.id, func.lower(Cartao.nome) == nome.lower())
    if ignorar_id is not None:
        consulta = consulta.where(Cartao.id != ignorar_id)
    if sessao.scalar(consulta) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f'Já existe um cartão chamado "{nome}"')


def montar_saida(sessao: Sessao, cartao: Cartao) -> CartaoSaida:
    hoje = date.today()
    ano, mes = mes_da_fatura(hoje, cartao.dia_fechamento, cartao.dia_vencimento)
    usado = limite_usado(sessao, cartao)
    anterior = resumo_da_fatura(sessao, cartao, *somar_meses(ano, mes, -1), hoje)
    return CartaoSaida(
        id=cartao.id,
        nome=cartao.nome,
        cor=cartao.cor,
        limite=cartao.limite,
        dia_fechamento=cartao.dia_fechamento,
        dia_vencimento=cartao.dia_vencimento,
        fatura_atual=resumo_da_fatura(sessao, cartao, ano, mes, hoje),
        fatura_fechada=anterior if anterior.restante > 0 else None,
        limite_usado=usado,
        disponivel=cartao.limite - usado,
    )


@router.get("", response_model=list[CartaoSaida])
def listar(sessao: Sessao, usuario: UsuarioAtual):
    cartoes = sessao.scalars(select(Cartao).where(Cartao.usuario_id == usuario.id).order_by(Cartao.id)).all()
    return [montar_saida(sessao, cartao) for cartao in cartoes]


@router.post("", response_model=CartaoSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: CartaoCriar, sessao: Sessao, usuario: UsuarioAtual):
    garantir_nome_livre(sessao, usuario, dados.nome)
    cartao = Cartao(**dados.model_dump(), usuario_id=usuario.id)
    sessao.add(cartao)
    sessao.commit()
    return montar_saida(sessao, cartao)


@router.patch("/{cartao_id}", response_model=CartaoSaida)
def atualizar(cartao_id: int, dados: CartaoAtualizar, sessao: Sessao, usuario: UsuarioAtual):
    cartao = buscar_ou_404(sessao, usuario, cartao_id)
    mudancas = dados.model_dump(exclude_unset=True)
    if "nome" in mudancas:
        garantir_nome_livre(sessao, usuario, mudancas["nome"], ignorar_id=cartao.id)
    for campo, valor in mudancas.items():
        setattr(cartao, campo, valor)
    sessao.commit()
    return montar_saida(sessao, cartao)


@router.delete("/{cartao_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir(cartao_id: int, sessao: Sessao, usuario: UsuarioAtual):
    cartao = buscar_ou_404(sessao, usuario, cartao_id)
    em_uso = sessao.scalar(select(func.count()).where(Transacao.cartao_id == cartao.id))
    if em_uso:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"O cartão tem {em_uso} compra(s). Mova ou exclua essas compras antes.",
        )
    sessao.delete(cartao)
    sessao.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{cartao_id}/faturas/{mes}", response_model=FaturaDetalhe)
def fatura(cartao_id: int, mes: MesDaFatura, sessao: Sessao, usuario: UsuarioAtual):
    """Uma fatura (identificada pelo mês do vencimento) com as compras que entraram nela."""
    cartao = buscar_ou_404(sessao, usuario, cartao_id)
    ano, numero = (int(parte) for parte in mes.split("-"))
    resumo = resumo_da_fatura(sessao, cartao, ano, numero)
    compras = sessao.scalars(
        select(Transacao)
        .where(Transacao.cartao_id == cartao.id, Transacao.data.between(resumo.inicio, resumo.fechamento))
        .order_by(Transacao.data.desc(), Transacao.id.desc())
    ).all()
    return FaturaDetalhe(**resumo.model_dump(), transacoes=[TransacaoSaida.model_validate(t) for t in compras])


@router.post("/{cartao_id}/faturas/{mes}/pagamento", response_model=FaturaResumo, status_code=status.HTTP_201_CREATED)
def pagar(cartao_id: int, mes: MesDaFatura, dados: PagamentoCriar, sessao: Sessao, usuario: UsuarioAtual):
    """Paga a fatura (toda ou parte) com dinheiro de uma conta."""
    cartao = buscar_ou_404(sessao, usuario, cartao_id)
    conta = sessao.get(Conta, dados.conta_id)
    if conta is None or conta.usuario_id != usuario.id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Conta não encontrada")

    ano, numero = (int(parte) for parte in mes.split("-"))
    resumo = resumo_da_fatura(sessao, cartao, ano, numero)
    if resumo.restante <= 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "Esta fatura não tem nada a pagar")
    valor = dados.valor if dados.valor is not None else resumo.restante
    if valor > resumo.restante:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"O valor passa do que falta pagar desta fatura ({resumo.restante})",
        )

    sessao.add(
        PagamentoFatura(
            usuario_id=usuario.id,
            cartao_id=cartao.id,
            conta_id=conta.id,
            fatura=mes,
            valor=valor,
            data=dados.data or date.today(),
        )
    )
    sessao.commit()
    return resumo_da_fatura(sessao, cartao, ano, numero)
