"""Contas (bancos, carteira...) e a regra de que cada transação sai de uma conta ou de um cartão."""


def test_cadastro_ja_vem_com_uma_carteira(cliente):
    contas = cliente.get("/contas").json()
    assert [(c["nome"], c["tipo"], c["saldo_atual"]) for c in contas] == [("Carteira", "carteira", 0.0)]


def test_cria_conta_com_saldo_inicial(cliente):
    resposta = cliente.post("/contas", json={"nome": " Nubank ", "tipo": "corrente", "saldo_inicial": 1500.5})
    assert resposta.status_code == 201
    conta = resposta.json()
    assert conta["nome"] == "Nubank"
    assert conta["saldo_inicial"] == 1500.5
    assert conta["saldo_atual"] == 1500.5


def test_nome_de_conta_repetido_e_recusado(cliente):
    cliente.post("/contas", json={"nome": "Nubank"})
    assert cliente.post("/contas", json={"nome": "nubank"}).status_code == 409


def test_transacao_sem_conta_usa_a_primeira(cliente, criar_transacao):
    carteira = cliente.get("/contas").json()[0]
    transacao = criar_transacao()
    assert transacao["conta"]["id"] == carteira["id"]
    assert transacao["cartao"] is None


def test_saldo_da_conta_soma_receitas_e_tira_despesas(cliente, categorias, criar_transacao):
    conta = cliente.post("/contas", json={"nome": "Nubank", "saldo_inicial": 1000}).json()
    criar_transacao(valor=300, conta_id=conta["id"])
    criar_transacao(tipo="receita", valor=2000, categoria_id=categorias["Salário"], conta_id=conta["id"])

    nubank = next(c for c in cliente.get("/contas").json() if c["id"] == conta["id"])
    assert nubank["saldo_atual"] == 2700.0
    assert cliente.get("/dashboard/resumo?mes=2026-11").json()["saldo_acumulado"] == 2700.0


def test_lancamento_futuro_so_entra_no_saldo_previsto(cliente, criar_transacao):
    conta = cliente.post("/contas", json={"nome": "Nubank", "saldo_inicial": 1000}).json()
    criar_transacao(valor=200, data="2099-01-10", conta_id=conta["id"])

    nubank = next(c for c in cliente.get("/contas").json() if c["id"] == conta["id"])
    assert nubank["saldo_atual"] == 1000.0
    assert nubank["saldo_previsto"] == 800.0


def test_conta_de_outra_pessoa_nao_pode_ser_usada(cliente, outro_cliente, criar_transacao, categorias):
    conta_do_bruno = outro_cliente.get("/contas").json()[0]
    resposta = cliente.post(
        "/transacoes",
        json={
            "descricao": "Mercado",
            "valor": 10,
            "tipo": "despesa",
            "data": "2026-11-10",
            "categoria_id": categorias["Alimentação"],
            "conta_id": conta_do_bruno["id"],
        },
    )
    assert resposta.status_code == 422
    assert cliente.patch(f"/contas/{conta_do_bruno['id']}", json={"nome": "X"}).status_code == 404


def test_nao_exclui_conta_em_uso_nem_a_ultima(cliente, criar_transacao):
    carteira = cliente.get("/contas").json()[0]
    assert cliente.delete(f"/contas/{carteira['id']}").status_code == 409  # é a única

    nubank = cliente.post("/contas", json={"nome": "Nubank"}).json()
    criar_transacao(conta_id=nubank["id"])
    assert cliente.delete(f"/contas/{nubank['id']}").status_code == 409  # tem transação

    vazia = cliente.post("/contas", json={"nome": "Poupança", "tipo": "poupanca"}).json()
    assert cliente.delete(f"/contas/{vazia['id']}").status_code == 204


def test_filtra_transacoes_por_conta(cliente, criar_transacao):
    nubank = cliente.post("/contas", json={"nome": "Nubank"}).json()
    criar_transacao(descricao="Na carteira")
    criar_transacao(descricao="No Nubank", conta_id=nubank["id"])

    resposta = cliente.get(f"/transacoes?conta_id={nubank['id']}")
    assert [t["descricao"] for t in resposta.json()] == ["No Nubank"]
