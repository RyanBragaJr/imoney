"""Números para a tela de dashboard. Toda a soma é feita no banco (SUM / GROUP BY), não no Python."""

import calendar
from datetime import date, timedelta
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import case, extract, func, select

from app.dependencias import EspacoAtual, Sessao
from app.financas import saldos_das_contas
from app.models import Categoria, Espaco, TipoTransacao, Transacao
from app.schemas import ContasPendentes, Dre, LinhaDre, Resumo, TotalDoMes, TotalPorCategoria, TotaisPendentes

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

ZERO = Decimal("0.00")
CENTAVO = Decimal("0.01")

ParametroMes = Annotated[
    str | None,
    Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$", description="Mês no formato AAAA-MM (padrão: o mês atual)", examples=["2026-11"]),
]


def dinheiro(valor) -> Decimal:
    """Arredonda para centavos (o SQLite às vezes devolve somas com casas a mais)."""
    return Decimal(valor or 0).quantize(CENTAVO)


def ano_e_mes(mes: str | None) -> tuple[int, int]:
    if mes is None:
        hoje = date.today()
        return hoje.year, hoje.month
    ano, numero = mes.split("-")
    return int(ano), int(numero)


def limites_do_mes(ano: int, mes: int) -> tuple[date, date]:
    return date(ano, mes, 1), date(ano, mes, calendar.monthrange(ano, mes)[1])


def voltar_meses(ano: int, mes: int, quantos: int) -> tuple[int, int]:
    total = ano * 12 + (mes - 1) - quantos
    return total // 12, total % 12 + 1


# Soma só as receitas (ou só as despesas) dentro de um mesmo SELECT
soma_receitas = func.coalesce(func.sum(case((Transacao.tipo == TipoTransacao.RECEITA, Transacao.valor), else_=0)), 0)
soma_despesas = func.coalesce(func.sum(case((Transacao.tipo == TipoTransacao.DESPESA, Transacao.valor), else_=0)), 0)


@router.get("/resumo", response_model=Resumo)
def resumo(sessao: Sessao, espaco: EspacoAtual, mes: ParametroMes = None):
    """Receitas, despesas e saldo de um mês, mais o saldo geral (a soma de todas as contas).

    As compras no cartão contam como despesa no dia da compra; o saldo das contas só cai
    quando a fatura é paga.
    """
    ano, numero = ano_e_mes(mes)
    inicio, fim = limites_do_mes(ano, numero)

    receitas, despesas, quantidade = sessao.execute(
        select(soma_receitas, soma_despesas, func.count(Transacao.id)).where(
            Transacao.espaco_id == espaco.id, Transacao.data.between(inicio, fim)
        )
    ).one()

    return Resumo(
        mes=f"{ano:04d}-{numero:02d}",
        receitas=dinheiro(receitas),
        despesas=dinheiro(despesas),
        saldo=dinheiro(receitas) - dinheiro(despesas),
        quantidade_transacoes=quantidade,
        saldo_acumulado=sum(saldos_das_contas(sessao, espaco.id).values(), ZERO),
    )


@router.get("/por-categoria", response_model=list[TotalPorCategoria])
def por_categoria(
    sessao: Sessao,
    espaco: EspacoAtual,
    mes: ParametroMes = None,
    tipo: TipoTransacao = TipoTransacao.DESPESA,
):
    """Quanto foi em cada categoria no mês (para o gráfico de pizza), da maior para a menor."""
    inicio, fim = limites_do_mes(*ano_e_mes(mes))
    total = func.sum(Transacao.valor)
    linhas = sessao.execute(
        select(Categoria.id, Categoria.nome, Categoria.cor, Categoria.icone, total)
        .join(Transacao, Transacao.categoria_id == Categoria.id)
        .where(
            Transacao.espaco_id == espaco.id,
            Transacao.tipo == tipo,
            Transacao.data.between(inicio, fim),
        )
        .group_by(Categoria.id, Categoria.nome, Categoria.cor, Categoria.icone)
        .order_by(total.desc())
    ).all()

    soma_geral = sum((dinheiro(linha[4]) for linha in linhas), ZERO)
    return [
        TotalPorCategoria(
            categoria_id=categoria_id,
            nome=nome,
            cor=cor,
            icone=icone,
            total=dinheiro(valor),
            percentual=round(float(dinheiro(valor) / soma_geral * 100), 1) if soma_geral else 0.0,
        )
        for categoria_id, nome, cor, icone, valor in linhas
    ]


@router.get("/evolucao", response_model=list[TotalDoMes])
def evolucao(
    sessao: Sessao,
    espaco: EspacoAtual,
    meses: Annotated[int, Query(ge=1, le=24, description="Quantos meses mostrar")] = 6,
    ate: ParametroMes = None,
):
    """Receitas, despesas e saldo mês a mês (para o gráfico de barras), do mais antigo para o mais recente.
    Meses sem nenhuma transação aparecem com zero, para o gráfico não ficar com buracos."""
    ano_final, mes_final = ano_e_mes(ate)
    ano_inicial, mes_inicial = voltar_meses(ano_final, mes_final, meses - 1)
    inicio = date(ano_inicial, mes_inicial, 1)
    fim = limites_do_mes(ano_final, mes_final)[1]

    ano_col = extract("year", Transacao.data)
    mes_col = extract("month", Transacao.data)
    linhas = sessao.execute(
        select(ano_col, mes_col, soma_receitas, soma_despesas)
        .where(Transacao.espaco_id == espaco.id, Transacao.data.between(inicio, fim))
        .group_by(ano_col, mes_col)
    ).all()
    por_mes = {(int(ano), int(numero)): (dinheiro(r), dinheiro(d)) for ano, numero, r, d in linhas}

    resultado = []
    for passo in range(meses - 1, -1, -1):
        ano, numero = voltar_meses(ano_final, mes_final, passo)
        receitas, despesas = por_mes.get((ano, numero), (ZERO, ZERO))
        resultado.append(TotalDoMes(mes=f"{ano:04d}-{numero:02d}", receitas=receitas, despesas=despesas, saldo=receitas - despesas))
    return resultado


def montar_dre(sessao: Sessao, espaco: Espaco, ano: int) -> Dre:
    """Receitas e despesas do ano por categoria e mês, somadas no banco. Conta pela data do lançamento
    (regime de competência), pago ou não, como o resto do painel."""
    mes_col = extract("month", Transacao.data)
    linhas = sessao.execute(
        select(Transacao.tipo, Categoria.id, Categoria.nome, mes_col, func.sum(Transacao.valor))
        .join(Categoria, Transacao.categoria_id == Categoria.id)
        .where(Transacao.espaco_id == espaco.id, Transacao.data.between(date(ano, 1, 1), date(ano, 12, 31)))
        .group_by(Transacao.tipo, Categoria.id, Categoria.nome, mes_col)
    ).all()
    por_tipo: dict[TipoTransacao, dict[int, tuple[str, list[Decimal]]]] = {tipo: {} for tipo in TipoTransacao}
    for tipo, categoria_id, nome, mes, soma in linhas:
        por_tipo[tipo].setdefault(categoria_id, (nome, [ZERO] * 12))[1][int(mes) - 1] = dinheiro(soma)

    def linha(nome: str, meses: list[Decimal]) -> LinhaDre:
        return LinhaDre(nome=nome, meses=meses, total=sum(meses, ZERO))

    def categorias(tipo: TipoTransacao) -> list[LinhaDre]:
        return sorted((linha(nome, meses) for nome, meses in por_tipo[tipo].values()), key=lambda l: (-l.total, l.nome))

    def somar(nome: str, parcelas: list[LinhaDre]) -> LinhaDre:
        return linha(nome, [sum((parcela.meses[i] for parcela in parcelas), ZERO) for i in range(12)])

    receitas, despesas = categorias(TipoTransacao.RECEITA), categorias(TipoTransacao.DESPESA)
    receita_bruta, total_despesas = somar("Receita bruta", receitas), somar("(−) Despesas", despesas)
    return Dre(
        ano=ano,
        receita_bruta=receita_bruta,
        receitas=receitas,
        total_despesas=total_despesas,
        despesas=despesas,
        resultado=linha("(=) Resultado", [r - d for r, d in zip(receita_bruta.meses, total_despesas.meses)]),
    )


@router.get("/dre", response_model=Dre)
def dre(
    sessao: Sessao,
    espaco: EspacoAtual,
    ano: Annotated[int | None, Query(ge=2000, le=2100, description="Ano (padrão: o atual)")] = None,
):
    """DRE simplificada: receita bruta, despesas por categoria e o resultado, mês a mês."""
    return montar_dre(sessao, espaco, ano or date.today().year)


@router.get("/pendentes", response_model=ContasPendentes)
def pendentes(sessao: Sessao, espaco: EspacoAtual):
    """Contas a pagar e a receber que ainda não foram pagas: quanto já venceu, quanto vence
    nos próximos 7 dias e o total em aberto."""
    hoje = date.today()
    venceu = Transacao.data < hoje
    somar_se = lambda condicao: func.coalesce(func.sum(case((condicao, Transacao.valor), else_=0)), 0)  # noqa: E731
    linhas = sessao.execute(
        select(
            Transacao.tipo,
            somar_se(venceu),
            func.coalesce(func.sum(case((venceu, 1), else_=0)), 0),
            somar_se(Transacao.data.between(hoje, hoje + timedelta(days=7))),
            func.sum(Transacao.valor),
        )
        .where(Transacao.espaco_id == espaco.id, Transacao.pago.is_(False))
        .group_by(Transacao.tipo)
    ).all()

    totais = {
        tipo: TotaisPendentes(vencido=dinheiro(v), quantidade_vencida=int(q), proximos_7_dias=dinheiro(p), total=dinheiro(t))
        for tipo, v, q, p, t in linhas
    }
    nada = TotaisPendentes(vencido=ZERO, quantidade_vencida=0, proximos_7_dias=ZERO, total=ZERO)
    return ContasPendentes(
        a_pagar=totais.get(TipoTransacao.DESPESA, nada), a_receber=totais.get(TipoTransacao.RECEITA, nada)
    )
