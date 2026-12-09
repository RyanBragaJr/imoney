"""Contas a pagar e a receber: transações pendentes, que só mexem no saldo quando são pagas."""

from datetime import date, timedelta


def dia(daqui_a: int) -> str:
    return (date.today() + timedelta(days=daqui_a)).isoformat()


def test_conta_pendente_so_mexe_no_saldo_quando_paga(cliente, criar_transacao):
    conta = cliente.get("/contas").json()[0]
    inicial = conta["saldo_atual"]

    def saldos():
        atual = next(c for c in cliente.get("/contas").json() if c["id"] == conta["id"])
        return atual["saldo_atual"], atual["saldo_previsto"]

    boleto = criar_transacao(descricao="Aluguel", valor=1500, data=dia(-2), pago=False)
    assert boleto["pago"] is False
    assert saldos() == (inicial, inicial - 1500)  # já entra no previsto, mas o dinheiro ainda não saiu

    assert cliente.patch(f"/transacoes/{boleto['id']}", json={"pago": True}).json()["pago"] is True
    assert saldos() == (inicial - 1500, inicial - 1500)


def test_compra_no_cartao_nao_fica_pendente(cliente, criar_transacao, categorias):
    cartao = cliente.post("/cartoes", json={"nome": "Nubank", "limite": 1000, "dia_fechamento": 3, "dia_vencimento": 10})
    cartao_id = cartao.json()["id"]
    compra = {"descricao": "Loja", "valor": 50, "tipo": "despesa", "data": dia(0), "categoria_id": categorias["Alimentação"]}

    resposta = cliente.post("/transacoes", json=compra | {"cartao_id": cartao_id, "pago": False})
    assert resposta.status_code == 422
    assert resposta.json()["detail"] == "Compra no cartão não fica pendente: ela entra na fatura"

    feita = criar_transacao(cartao_id=cartao_id)
    assert cliente.patch(f"/transacoes/{feita['id']}", json={"pago": False}).status_code == 422


def test_pendentes_vem_pela_data_de_vencimento(cliente, criar_transacao):
    criar_transacao(descricao="Já paga")
    criar_transacao(descricao="Luz", data=dia(10), pago=False)
    criar_transacao(descricao="Internet", data=dia(-5), pago=False)

    assert [t["descricao"] for t in cliente.get("/transacoes?pago=false").json()] == ["Internet", "Luz"]
    assert [t["descricao"] for t in cliente.get("/transacoes?pago=true").json()] == ["Já paga"]


def test_painel_mostra_o_que_venceu_e_o_que_vem(cliente, criar_transacao, categorias):
    criar_transacao(descricao="Fornecedor atrasado", valor=300, data=dia(-3), pago=False)
    criar_transacao(descricao="Imposto", valor=200, data=dia(5), pago=False)
    criar_transacao(descricao="Aluguel", valor=1000, data=dia(30), pago=False)
    criar_transacao(descricao="Já paga", valor=999, data=dia(-1))
    criar_transacao(descricao="Cliente", valor=800, tipo="receita", categoria_id=categorias["Salário"], data=dia(-1), pago=False)

    pendentes = cliente.get("/dashboard/pendentes").json()
    assert pendentes["a_pagar"] == {"vencido": 300, "quantidade_vencida": 1, "proximos_7_dias": 200, "total": 1500}
    assert pendentes["a_receber"] == {"vencido": 800, "quantidade_vencida": 1, "proximos_7_dias": 0, "total": 800}


def test_sem_pendentes_tudo_zero(cliente, criar_transacao):
    criar_transacao()
    pendentes = cliente.get("/dashboard/pendentes").json()
    assert pendentes["a_pagar"]["total"] == pendentes["a_receber"]["total"] == 0
