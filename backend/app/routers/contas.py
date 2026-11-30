from datetime import date

from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import func, select

from app.dependencias import Sessao, UsuarioAtual
from app.financas import saldos_das_contas
from app.models import Conta, PagamentoFatura, Transacao, Usuario
from app.schemas import ContaAtualizar, ContaCriar, ContaSaida

router = APIRouter(prefix="/contas", tags=["Contas"])


def buscar_ou_404(sessao: Sessao, usuario: Usuario, conta_id: int) -> Conta:
    conta = sessao.get(Conta, conta_id)
    if conta is None or conta.usuario_id != usuario.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conta não encontrada")
    return conta


def garantir_nome_livre(sessao: Sessao, usuario: Usuario, nome: str, ignorar_id: int | None = None) -> None:
    consulta = select(Conta).where(Conta.usuario_id == usuario.id, func.lower(Conta.nome) == nome.lower())
    if ignorar_id is not None:
        consulta = consulta.where(Conta.id != ignorar_id)
    if sessao.scalar(consulta) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f'Já existe uma conta chamada "{nome}"')


def com_saldos(sessao: Sessao, usuario: Usuario, contas: list[Conta]) -> list[ContaSaida]:
    atuais = saldos_das_contas(sessao, usuario.id, ate=date.today())
    previstos = saldos_das_contas(sessao, usuario.id)
    return [
        ContaSaida(
            id=conta.id,
            nome=conta.nome,
            tipo=conta.tipo,
            cor=conta.cor,
            saldo_inicial=conta.saldo_inicial,
            saldo_atual=atuais[conta.id],
            saldo_previsto=previstos[conta.id],
        )
        for conta in contas
    ]


@router.get("", response_model=list[ContaSaida])
def listar(sessao: Sessao, usuario: UsuarioAtual):
    contas = sessao.scalars(select(Conta).where(Conta.usuario_id == usuario.id).order_by(Conta.id)).all()
    return com_saldos(sessao, usuario, list(contas))


@router.post("", response_model=ContaSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: ContaCriar, sessao: Sessao, usuario: UsuarioAtual):
    garantir_nome_livre(sessao, usuario, dados.nome)
    conta = Conta(**dados.model_dump(), usuario_id=usuario.id)
    sessao.add(conta)
    sessao.commit()
    return com_saldos(sessao, usuario, [conta])[0]


@router.patch("/{conta_id}", response_model=ContaSaida)
def atualizar(conta_id: int, dados: ContaAtualizar, sessao: Sessao, usuario: UsuarioAtual):
    conta = buscar_ou_404(sessao, usuario, conta_id)
    mudancas = dados.model_dump(exclude_unset=True)
    if "nome" in mudancas:
        garantir_nome_livre(sessao, usuario, mudancas["nome"], ignorar_id=conta.id)
    for campo, valor in mudancas.items():
        setattr(conta, campo, valor)
    sessao.commit()
    return com_saldos(sessao, usuario, [conta])[0]


@router.delete("/{conta_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir(conta_id: int, sessao: Sessao, usuario: UsuarioAtual):
    conta = buscar_ou_404(sessao, usuario, conta_id)

    quantas_contas = sessao.scalar(select(func.count()).where(Conta.usuario_id == usuario.id))
    if quantas_contas <= 1:
        raise HTTPException(status.HTTP_409_CONFLICT, "Você precisa de pelo menos uma conta.")

    em_uso = sessao.scalar(select(func.count()).where(Transacao.conta_id == conta.id)) + sessao.scalar(
        select(func.count()).where(PagamentoFatura.conta_id == conta.id)
    )
    if em_uso:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"A conta tem {em_uso} lançamento(s). Mova ou exclua esses lançamentos antes.",
        )
    sessao.delete(conta)
    sessao.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
