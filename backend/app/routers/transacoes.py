from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import func, select

from app.dependencias import Sessao, UsuarioAtual
from app.models import Categoria, TipoTransacao, Transacao, Usuario
from app.schemas import TransacaoAtualizar, TransacaoCriar, TransacaoSaida

router = APIRouter(prefix="/transacoes", tags=["Transações"])


def buscar_ou_404(sessao: Sessao, usuario: Usuario, transacao_id: int) -> Transacao:
    transacao = sessao.get(Transacao, transacao_id)
    # Transação de outra pessoa responde 404, como se não existisse
    if transacao is None or transacao.usuario_id != usuario.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Transação não encontrada")
    return transacao


def validar_categoria(sessao: Sessao, usuario: Usuario, categoria_id: int, tipo: TipoTransacao) -> None:
    """A categoria precisa ser da própria pessoa e do mesmo tipo da transação."""
    categoria = sessao.get(Categoria, categoria_id)
    if categoria is None or categoria.usuario_id != usuario.id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Categoria não encontrada")
    if categoria.tipo != tipo:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f'A categoria "{categoria.nome}" é de {categoria.tipo.value}, mas a transação é de {tipo.value}',
        )


@router.get("", response_model=list[TransacaoSaida])
def listar(
    sessao: Sessao,
    usuario: UsuarioAtual,
    response: Response,
    tipo: TipoTransacao | None = None,
    categoria_id: int | None = None,
    inicio: Annotated[date | None, Query(description="Data inicial (inclusive)")] = None,
    fim: Annotated[date | None, Query(description="Data final (inclusive)")] = None,
    busca: Annotated[str | None, Query(description="Procura na descrição")] = None,
    limite: Annotated[int, Query(ge=1, le=200)] = 50,
    deslocamento: Annotated[int, Query(ge=0)] = 0,
):
    filtros = [Transacao.usuario_id == usuario.id]
    if tipo is not None:
        filtros.append(Transacao.tipo == tipo)
    if categoria_id is not None:
        filtros.append(Transacao.categoria_id == categoria_id)
    if inicio is not None:
        filtros.append(Transacao.data >= inicio)
    if fim is not None:
        filtros.append(Transacao.data <= fim)
    if busca:
        filtros.append(Transacao.descricao.ilike(f"%{busca.strip()}%"))

    # O total vai num cabeçalho, para o front-end montar a paginação
    total = sessao.scalar(select(func.count()).select_from(Transacao).where(*filtros))
    response.headers["X-Total-Count"] = str(total)

    consulta = (
        select(Transacao)
        .where(*filtros)
        .order_by(Transacao.data.desc(), Transacao.id.desc())
        .limit(limite)
        .offset(deslocamento)
    )
    return sessao.scalars(consulta).all()


@router.get("/{transacao_id}", response_model=TransacaoSaida)
def obter(transacao_id: int, sessao: Sessao, usuario: UsuarioAtual):
    return buscar_ou_404(sessao, usuario, transacao_id)


@router.post("", response_model=TransacaoSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: TransacaoCriar, sessao: Sessao, usuario: UsuarioAtual):
    validar_categoria(sessao, usuario, dados.categoria_id, dados.tipo)
    transacao = Transacao(**dados.model_dump(), usuario_id=usuario.id)
    sessao.add(transacao)
    sessao.commit()
    sessao.refresh(transacao)
    return transacao


@router.patch("/{transacao_id}", response_model=TransacaoSaida)
def atualizar(transacao_id: int, dados: TransacaoAtualizar, sessao: Sessao, usuario: UsuarioAtual):
    transacao = buscar_ou_404(sessao, usuario, transacao_id)
    mudancas = dados.model_dump(exclude_unset=True)

    # Se mudou o tipo ou a categoria, confere se a combinação final continua válida
    if "tipo" in mudancas or "categoria_id" in mudancas:
        validar_categoria(
            sessao,
            usuario,
            mudancas.get("categoria_id", transacao.categoria_id),
            mudancas.get("tipo", transacao.tipo),
        )

    for campo, valor in mudancas.items():
        setattr(transacao, campo, valor)
    sessao.commit()
    sessao.refresh(transacao)
    return transacao


@router.delete("/{transacao_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir(transacao_id: int, sessao: Sessao, usuario: UsuarioAtual):
    sessao.delete(buscar_ou_404(sessao, usuario, transacao_id))
    sessao.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
