import calendar
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import func, select

from app.dependencias import Sessao, UsuarioAtual
from app.financas import ZERO, dinheiro
from app.models import Categoria, Meta, TipoTransacao, Transacao, Usuario
from app.schemas import CategoriaSaida, MetaAtualizar, MetaCriar, MetaSaida

router = APIRouter(prefix="/metas", tags=["Metas"])


def buscar_ou_404(sessao: Sessao, usuario: Usuario, meta_id: int) -> Meta:
    meta = sessao.get(Meta, meta_id)
    if meta is None or meta.usuario_id != usuario.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Meta não encontrada")
    return meta


def limites_do_mes(mes: str | None) -> tuple[date, date]:
    if mes is None:
        hoje = date.today()
        ano, numero = hoje.year, hoje.month
    else:
        ano, numero = (int(parte) for parte in mes.split("-"))
    return date(ano, numero, 1), date(ano, numero, calendar.monthrange(ano, numero)[1])


def com_progresso(sessao: Sessao, usuario: Usuario, metas: list[Meta], mes: str | None) -> list[MetaSaida]:
    inicio, fim = limites_do_mes(mes)
    gastos = dict(
        sessao.execute(
            select(Transacao.categoria_id, func.sum(Transacao.valor))
            .where(
                Transacao.usuario_id == usuario.id,
                Transacao.tipo == TipoTransacao.DESPESA,
                Transacao.data.between(inicio, fim),
            )
            .group_by(Transacao.categoria_id)
        ).all()
    )
    saida = []
    for meta in metas:
        gasto = dinheiro(gastos.get(meta.categoria_id))
        limite = dinheiro(meta.limite_mensal)
        saida.append(
            MetaSaida(
                id=meta.id,
                categoria=CategoriaSaida.model_validate(meta.categoria),
                limite_mensal=limite,
                gasto=gasto,
                restante=limite - gasto,
                percentual=round(float(gasto / limite * 100), 1) if limite > ZERO else 0.0,
            )
        )
    # As que estão mais perto (ou além) do limite aparecem primeiro
    return sorted(saida, key=lambda m: m.percentual, reverse=True)


@router.get("", response_model=list[MetaSaida])
def listar(
    sessao: Sessao,
    usuario: UsuarioAtual,
    mes: Annotated[str | None, Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$", description="AAAA-MM (padrão: mês atual)")] = None,
):
    metas = sessao.scalars(select(Meta).where(Meta.usuario_id == usuario.id)).all()
    return com_progresso(sessao, usuario, list(metas), mes)


@router.post("", response_model=MetaSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: MetaCriar, sessao: Sessao, usuario: UsuarioAtual):
    categoria = sessao.get(Categoria, dados.categoria_id)
    if categoria is None or categoria.usuario_id != usuario.id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Categoria não encontrada")
    if categoria.tipo != TipoTransacao.DESPESA:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Metas de gasto só valem para categorias de despesa")
    existente = sessao.scalar(select(Meta).where(Meta.usuario_id == usuario.id, Meta.categoria_id == categoria.id))
    if existente is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f'Já existe uma meta para "{categoria.nome}". Edite a que existe.')

    meta = Meta(usuario_id=usuario.id, categoria_id=categoria.id, limite_mensal=dados.limite_mensal)
    sessao.add(meta)
    sessao.commit()
    sessao.refresh(meta)
    return com_progresso(sessao, usuario, [meta], None)[0]


@router.patch("/{meta_id}", response_model=MetaSaida)
def atualizar(meta_id: int, dados: MetaAtualizar, sessao: Sessao, usuario: UsuarioAtual):
    meta = buscar_ou_404(sessao, usuario, meta_id)
    meta.limite_mensal = Decimal(dados.limite_mensal)
    sessao.commit()
    return com_progresso(sessao, usuario, [meta], None)[0]


@router.delete("/{meta_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir(meta_id: int, sessao: Sessao, usuario: UsuarioAtual):
    sessao.delete(buscar_ou_404(sessao, usuario, meta_id))
    sessao.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
