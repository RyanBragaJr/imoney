from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select

from app.dependencias import EspacoAtual, Sessao, UsuarioAtual
from app.models import Cartao, Categoria, Conta, Espaco, TipoTransacao, Transacao
from app.schemas import TransacaoAtualizar, TransacaoCriar, TransacaoSaida

router = APIRouter(prefix="/transacoes", tags=["Transações"])


def buscar_ou_404(sessao: Sessao, espaco: Espaco, transacao_id: int) -> Transacao:
    transacao = sessao.get(Transacao, transacao_id)
    # Transação de outro espaço responde 404, como se não existisse
    if transacao is None or transacao.espaco_id != espaco.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Transação não encontrada")
    return transacao


def validar_categoria(sessao: Sessao, espaco: Espaco, categoria_id: int, tipo: TipoTransacao) -> None:
    """A categoria precisa ser do mesmo espaço e do mesmo tipo da transação."""
    categoria = sessao.get(Categoria, categoria_id)
    if categoria is None or categoria.espaco_id != espaco.id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Categoria não encontrada")
    if categoria.tipo != tipo:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f'A categoria "{categoria.nome}" é de {categoria.tipo.value}, mas a transação é de {tipo.value}',
        )


def resolver_origem(
    sessao: Sessao, espaco: Espaco, tipo: TipoTransacao, conta_id: int | None, cartao_id: int | None
) -> tuple[int | None, int | None]:
    """Decide de onde sai o dinheiro: uma conta OU um cartão. Sem nenhum, usa a primeira conta."""
    if conta_id is not None and cartao_id is not None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Escolha uma conta ou um cartão, não os dois")

    if cartao_id is not None:
        cartao = sessao.get(Cartao, cartao_id)
        if cartao is None or cartao.espaco_id != espaco.id:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Cartão não encontrado")
        if tipo != TipoTransacao.DESPESA:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "No cartão de crédito só entram despesas")
        return None, cartao.id

    if conta_id is not None:
        conta = sessao.get(Conta, conta_id)
        if conta is None or conta.espaco_id != espaco.id:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Conta não encontrada")
        return conta.id, None

    primeira = sessao.scalar(select(Conta.id).where(Conta.espaco_id == espaco.id).order_by(Conta.id).limit(1))
    if primeira is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Cadastre uma conta antes de lançar transações")
    return primeira, None


def conferir_pendente(transacao: Transacao) -> None:
    # Compra no cartão já é controlada pela fatura: quem fica pendente é a fatura, não a compra
    if not transacao.pago and transacao.cartao_id is not None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Compra no cartão não fica pendente: ela entra na fatura")


@router.get("", response_model=list[TransacaoSaida])
def listar(
    sessao: Sessao,
    espaco: EspacoAtual,
    response: Response,
    tipo: TipoTransacao | None = None,
    categoria_id: int | None = None,
    conta_id: int | None = None,
    cartao_id: int | None = None,
    inicio: Annotated[date | None, Query(description="Data inicial (inclusive)")] = None,
    fim: Annotated[date | None, Query(description="Data final (inclusive)")] = None,
    busca: Annotated[str | None, Query(description="Procura na descrição e no cliente/fornecedor")] = None,
    pago: Annotated[bool | None, Query(description="false: só as contas a pagar e a receber")] = None,
    limite: Annotated[int, Query(ge=1, le=200)] = 50,
    deslocamento: Annotated[int, Query(ge=0)] = 0,
):
    filtros = [Transacao.espaco_id == espaco.id]
    if tipo is not None:
        filtros.append(Transacao.tipo == tipo)
    if categoria_id is not None:
        filtros.append(Transacao.categoria_id == categoria_id)
    if conta_id is not None:
        filtros.append(Transacao.conta_id == conta_id)
    if cartao_id is not None:
        filtros.append(Transacao.cartao_id == cartao_id)
    if inicio is not None:
        filtros.append(Transacao.data >= inicio)
    if fim is not None:
        filtros.append(Transacao.data <= fim)
    if busca:
        termo = f"%{busca.strip()}%"
        filtros.append(or_(Transacao.descricao.ilike(termo), Transacao.contraparte.ilike(termo)))
    if pago is not None:
        filtros.append(Transacao.pago.is_(pago))

    # O total vai num cabeçalho, para o front-end montar a paginação
    total = sessao.scalar(select(func.count()).select_from(Transacao).where(*filtros))
    response.headers["X-Total-Count"] = str(total)

    consulta = (
        select(Transacao)
        .where(*filtros)
        # Contas pendentes: a que vence primeiro vem primeiro; no resto, a mais recente
        .order_by(*((Transacao.data, Transacao.id) if pago is False else (Transacao.data.desc(), Transacao.id.desc())))
        .limit(limite)
        .offset(deslocamento)
    )
    return sessao.scalars(consulta).all()


@router.get("/{transacao_id}", response_model=TransacaoSaida)
def obter(transacao_id: int, sessao: Sessao, espaco: EspacoAtual):
    return buscar_ou_404(sessao, espaco, transacao_id)


@router.post("", response_model=TransacaoSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: TransacaoCriar, sessao: Sessao, espaco: EspacoAtual, usuario: UsuarioAtual):
    validar_categoria(sessao, espaco, dados.categoria_id, dados.tipo)
    conta_id, cartao_id = resolver_origem(sessao, espaco, dados.tipo, dados.conta_id, dados.cartao_id)
    campos = dados.model_dump(exclude={"conta_id", "cartao_id"})
    transacao = Transacao(
        **campos, conta_id=conta_id, cartao_id=cartao_id, espaco_id=espaco.id, criado_por_id=usuario.id
    )
    conferir_pendente(transacao)
    sessao.add(transacao)
    sessao.commit()
    sessao.refresh(transacao)
    return transacao


@router.patch("/{transacao_id}", response_model=TransacaoSaida)
def atualizar(transacao_id: int, dados: TransacaoAtualizar, sessao: Sessao, espaco: EspacoAtual):
    transacao = buscar_ou_404(sessao, espaco, transacao_id)
    mudancas = dados.model_dump(exclude_unset=True)

    # Se mudou o tipo ou a categoria, confere se a combinação final continua válida
    if "tipo" in mudancas or "categoria_id" in mudancas:
        validar_categoria(
            sessao,
            espaco,
            mudancas.get("categoria_id", transacao.categoria_id),
            mudancas.get("tipo", transacao.tipo),
        )

    # Trocar a origem: mandar um cartão tira a conta, e vice-versa
    origem_mudou = {"conta_id", "cartao_id", "tipo"} & mudancas.keys()
    if origem_mudou:
        conta_id = mudancas.pop("conta_id", None)
        cartao_id = mudancas.pop("cartao_id", None)
        if conta_id is None and cartao_id is None:
            conta_id, cartao_id = transacao.conta_id, transacao.cartao_id
        transacao.conta_id, transacao.cartao_id = resolver_origem(
            sessao, espaco, mudancas.get("tipo", transacao.tipo), conta_id, cartao_id
        )

    for campo, valor in mudancas.items():
        setattr(transacao, campo, valor)
    conferir_pendente(transacao)
    sessao.commit()
    sessao.refresh(transacao)
    return transacao


@router.delete("/{transacao_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir(transacao_id: int, sessao: Sessao, espaco: EspacoAtual):
    sessao.delete(buscar_ou_404(sessao, espaco, transacao_id))
    sessao.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
