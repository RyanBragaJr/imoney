"""Cartões de crédito: em qual fatura cai cada compra, pagamento e limite."""

from datetime import date

import pytest

from app.financas import mes_da_fatura, periodo_da_fatura


# ----------------------------------------------------------------- regra da fatura (sem banco)
@pytest.mark.parametrize(
    ("compra", "esperado"),
    [
        (date(2026, 11, 2), (2026, 11)),  # antes do fechamento (dia 3): vence em 10/11
        (date(2026, 11, 3), (2026, 11)),  # no dia do fechamento ainda entra
        (date(2026, 11, 4), (2026, 12)),  # depois do fechamento: próxima fatura
        (date(2026, 12, 20), (2027, 1)),  # atravessa o ano
    ],
)
def test_fatura_que_vence_depois_do_fechamento(compra, esperado):
    assert mes_da_fatura(compra, dia_fechamento=3, dia_vencimento=10) == esperado


def test_fatura_que_vence_no_mes_seguinte_ao_fechamento():
    # Fecha dia 25 e vence dia 5: a compra de 20/11 fecha em 25/11 e vence em 05/12
    assert mes_da_fatura(date(2026, 11, 20), dia_fechamento=25, dia_vencimento=5) == (2026, 12)
    assert mes_da_fatura(date(2026, 11, 26), dia_fechamento=25, dia_vencimento=5) == (2027, 1)


def test_periodo_da_fatura():
    inicio, fechamento, vencimento = periodo_da_fatura(2026, 11, dia_fechamento=3, dia_vencimento=10)
    assert (inicio, fechamento, vencimento) == (date(2026, 10, 4), date(2026, 11, 3), date(2026, 11, 10))

    inicio, fechamento, vencimento = periodo_da_fatura(2026, 12, dia_fechamento=25, dia_vencimento=5)
    assert (inicio, fechamento, vencimento) == (date(2026, 10, 26), date(2026, 11, 25), date(2026, 12, 5))


# ----------------------------------------------------------------- pela API
@pytest.fixture
def cartao(cliente):
    resposta = cliente.post(
        "/cartoes", json={"nome": "Cartão Nubank", "limite": 3000, "dia_fechamento": 3, "dia_vencimento": 10}
    )
    assert resposta.status_code == 201, resposta.text
    return resposta.json()


def test_compra_no_cartao_nao_mexe_no_saldo_da_conta(cliente, cartao, criar_transacao):
    criar_transacao(valor=250, cartao_id=cartao["id"], data="2026-11-02")
    carteira = cliente.get("/contas").json()[0]
    assert carteira["saldo_atual"] == 0.0

    # Mas conta como despesa do mês (o gasto aconteceu)
    assert cliente.get("/dashboard/resumo?mes=2026-11").json()["despesas"] == 250.0


def test_fatura_junta_as_compras_do_periodo(cliente, cartao, criar_transacao):
    criar_transacao(descricao="Antes", valor=100, cartao_id=cartao["id"], data="2026-10-04")
    criar_transacao(descricao="Fechamento", valor=50, cartao_id=cartao["id"], data="2026-11-03")
    criar_transacao(descricao="Próxima", valor=999, cartao_id=cartao["id"], data="2026-11-04")

    fatura = cliente.get(f"/cartoes/{cartao['id']}/faturas/2026-11").json()
    assert fatura["total"] == 150.0
    assert [t["descricao"] for t in fatura["transacoes"]] == ["Fechamento", "Antes"]
    assert (fatura["fechamento"], fatura["vencimento"]) == ("2026-11-03", "2026-11-10")


def test_pagar_fatura_tira_da_conta_e_marca_como_paga(cliente, cartao, criar_transacao):
    nubank = cliente.post("/contas", json={"nome": "Nubank", "saldo_inicial": 1000}).json()
    criar_transacao(valor=300, cartao_id=cartao["id"], data="2026-10-20")

    parcial = cliente.post(
        f"/cartoes/{cartao['id']}/faturas/2026-11/pagamento", json={"conta_id": nubank["id"], "valor": 100}
    )
    assert parcial.status_code == 201
    assert parcial.json()["restante"] == 200.0
    assert parcial.json()["status"] != "paga"

    resto = cliente.post(f"/cartoes/{cartao['id']}/faturas/2026-11/pagamento", json={"conta_id": nubank["id"]})
    assert resto.json()["status"] == "paga"
    assert resto.json()["pago"] == 300.0

    conta = next(c for c in cliente.get("/contas").json() if c["id"] == nubank["id"])
    assert conta["saldo_atual"] == 700.0
    # Pagar a fatura não é despesa nova: a despesa foi a compra
    assert cliente.get("/dashboard/resumo?mes=2026-11").json()["despesas"] == 0.0


def test_nao_paga_mais_que_o_restante(cliente, cartao, criar_transacao):
    carteira = cliente.get("/contas").json()[0]
    criar_transacao(valor=100, cartao_id=cartao["id"], data="2026-10-20")
    resposta = cliente.post(
        f"/cartoes/{cartao['id']}/faturas/2026-11/pagamento", json={"conta_id": carteira["id"], "valor": 150}
    )
    assert resposta.status_code == 422

    vazia = cliente.post(f"/cartoes/{cartao['id']}/faturas/2027-05/pagamento", json={"conta_id": carteira["id"]})
    assert vazia.status_code == 409


def test_limite_disponivel(cliente, cartao, criar_transacao):
    criar_transacao(valor=1200, cartao_id=cartao["id"], data="2026-10-20")
    dados = next(c for c in cliente.get("/cartoes").json() if c["id"] == cartao["id"])
    assert dados["limite_usado"] == 1200.0
    assert dados["disponivel"] == 1800.0


def test_cartao_so_aceita_despesa(cliente, cartao, categorias):
    resposta = cliente.post(
        "/transacoes",
        json={
            "descricao": "Salário",
            "valor": 100,
            "tipo": "receita",
            "data": "2026-11-05",
            "categoria_id": categorias["Salário"],
            "cartao_id": cartao["id"],
        },
    )
    assert resposta.status_code == 422


def test_conta_e_cartao_juntos_e_recusado(cliente, cartao, criar_transacao, categorias):
    carteira = cliente.get("/contas").json()[0]
    resposta = cliente.post(
        "/transacoes",
        json={
            "descricao": "Mercado",
            "valor": 10,
            "tipo": "despesa",
            "data": "2026-11-05",
            "categoria_id": categorias["Alimentação"],
            "conta_id": carteira["id"],
            "cartao_id": cartao["id"],
        },
    )
    assert resposta.status_code == 422


def test_mover_compra_do_cartao_para_a_conta(cliente, cartao, criar_transacao):
    carteira = cliente.get("/contas").json()[0]
    compra = criar_transacao(cartao_id=cartao["id"])
    movida = cliente.patch(f"/transacoes/{compra['id']}", json={"conta_id": carteira["id"]}).json()
    assert movida["cartao"] is None
    assert movida["conta"]["id"] == carteira["id"]


def test_dias_invalidos_sao_recusados(cliente):
    resposta = cliente.post("/cartoes", json={"nome": "X", "limite": 100, "dia_fechamento": 31, "dia_vencimento": 5})
    assert resposta.status_code == 422


def test_nao_exclui_cartao_com_compras(cliente, cartao, criar_transacao):
    criar_transacao(cartao_id=cartao["id"])
    assert cliente.delete(f"/cartoes/{cartao['id']}").status_code == 409


def test_cartao_de_outra_pessoa(cliente, outro_cliente, cartao):
    assert outro_cliente.get(f"/cartoes/{cartao['id']}/faturas/2026-11").status_code == 404
