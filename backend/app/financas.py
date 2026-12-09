"""Cálculos usados por mais de uma rota: saldo das contas e faturas de cartão."""

from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.models import Cartao, Conta, PagamentoFatura, TipoTransacao, Transacao
from app.schemas import FaturaResumo

ZERO = Decimal("0.00")
CENTAVO = Decimal("0.01")


def dinheiro(valor) -> Decimal:
    """Arredonda para centavos (o SQLite às vezes devolve somas com casas a mais)."""
    return Decimal(valor or 0).quantize(CENTAVO)


def somar_meses(ano: int, mes: int, quantos: int) -> tuple[int, int]:
    """Anda (ou volta, se negativo) alguns meses, atravessando anos."""
    total = ano * 12 + (mes - 1) + quantos
    return total // 12, total % 12 + 1


def texto_do_mes(ano: int, mes: int) -> str:
    return f"{ano:04d}-{mes:02d}"


# ----------------------------------------------------------------- saldo das contas
def saldos_das_contas(sessao: Session, espaco_id: int, ate: date | None = None) -> dict[int, Decimal]:
    """Saldo de cada conta: saldo inicial + receitas - despesas - faturas pagas com ela.

    Compras no cartão não mexem na conta: o dinheiro só sai quando a fatura é paga.
    Com `ate`, considera só o que já foi pago até aquela data. Sem `ate`, é o saldo previsto:
    conta também o que foi lançado para depois e as contas a pagar e a receber.
    """
    ate_transacao = [] if ate is None else [Transacao.data <= ate, Transacao.pago.is_(True)]
    ate_pagamento = [] if ate is None else [PagamentoFatura.data <= ate]

    com_sinal = case((Transacao.tipo == TipoTransacao.RECEITA, Transacao.valor), else_=-Transacao.valor)
    movimentos = dict(
        sessao.execute(
            select(Transacao.conta_id, func.sum(com_sinal))
            .where(Transacao.espaco_id == espaco_id, Transacao.conta_id.is_not(None), *ate_transacao)
            .group_by(Transacao.conta_id)
        ).all()
    )
    pagamentos = dict(
        sessao.execute(
            select(PagamentoFatura.conta_id, func.sum(PagamentoFatura.valor))
            .where(PagamentoFatura.espaco_id == espaco_id, *ate_pagamento)
            .group_by(PagamentoFatura.conta_id)
        ).all()
    )
    contas = sessao.scalars(select(Conta).where(Conta.espaco_id == espaco_id)).all()
    return {
        conta.id: dinheiro(conta.saldo_inicial) + dinheiro(movimentos.get(conta.id)) - dinheiro(pagamentos.get(conta.id))
        for conta in contas
    }


# ----------------------------------------------------------------- faturas
def mes_da_fatura(data_compra: date, dia_fechamento: int, dia_vencimento: int) -> tuple[int, int]:
    """Em qual fatura (identificada pelo mês do vencimento) cai uma compra feita nesta data.

    Ex.: cartão que fecha dia 3 e vence dia 10. Compra em 02/11 entra na fatura que vence em 10/11;
    compra em 04/11 já passou do fechamento e vai para a que vence em 10/12.
    """
    ano, mes = data_compra.year, data_compra.month
    if data_compra.day > dia_fechamento:
        ano, mes = somar_meses(ano, mes, 1)
    # Se o vencimento é antes (ou no mesmo dia) do fechamento, a fatura vence no mês seguinte ao fechar
    if dia_vencimento <= dia_fechamento:
        ano, mes = somar_meses(ano, mes, 1)
    return ano, mes


def periodo_da_fatura(ano: int, mes: int, dia_fechamento: int, dia_vencimento: int) -> tuple[date, date, date]:
    """Para a fatura que vence em ano/mês: (primeiro dia de compras, dia do fechamento, dia do vencimento)."""
    ano_fechamento, mes_fechamento = (ano, mes) if dia_vencimento > dia_fechamento else somar_meses(ano, mes, -1)
    fechamento = date(ano_fechamento, mes_fechamento, dia_fechamento)
    ano_anterior, mes_anterior = somar_meses(ano_fechamento, mes_fechamento, -1)
    inicio = date(ano_anterior, mes_anterior, dia_fechamento) + timedelta(days=1)
    return inicio, fechamento, date(ano, mes, dia_vencimento)


def resumo_da_fatura(sessao: Session, cartao: Cartao, ano: int, mes: int, hoje: date | None = None) -> FaturaResumo:
    hoje = hoje or date.today()
    inicio, fechamento, vencimento = periodo_da_fatura(ano, mes, cartao.dia_fechamento, cartao.dia_vencimento)
    texto = texto_do_mes(ano, mes)

    total = dinheiro(
        sessao.scalar(
            select(func.sum(Transacao.valor)).where(
                Transacao.cartao_id == cartao.id, Transacao.data.between(inicio, fechamento)
            )
        )
    )
    pago = dinheiro(
        sessao.scalar(
            select(func.sum(PagamentoFatura.valor)).where(
                PagamentoFatura.cartao_id == cartao.id, PagamentoFatura.fatura == texto
            )
        )
    )
    restante = max(total - pago, ZERO)

    if total == ZERO and pago == ZERO:
        situacao = "sem_gastos"
    elif restante == ZERO:
        situacao = "paga"
    elif hoje > vencimento:
        situacao = "vencida"
    elif hoje > fechamento:
        situacao = "fechada"
    else:
        situacao = "aberta"

    return FaturaResumo(
        mes=texto,
        inicio=inicio,
        fechamento=fechamento,
        vencimento=vencimento,
        total=total,
        pago=pago,
        restante=restante,
        status=situacao,
    )


def limite_usado(sessao: Session, cartao: Cartao) -> Decimal:
    """Tudo o que foi comprado no cartão e ainda não foi pago."""
    comprado = dinheiro(sessao.scalar(select(func.sum(Transacao.valor)).where(Transacao.cartao_id == cartao.id)))
    pago = dinheiro(
        sessao.scalar(select(func.sum(PagamentoFatura.valor)).where(PagamentoFatura.cartao_id == cartao.id))
    )
    return max(comprado - pago, ZERO)
