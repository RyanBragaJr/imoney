"""Metas: limite de gasto mensal por categoria."""


def test_meta_mostra_quanto_ja_foi_gasto(cliente, categorias, criar_transacao):
    cliente.post("/metas", json={"categoria_id": categorias["Alimentação"], "limite_mensal": 800})
    criar_transacao(valor=200, data="2026-11-05")
    criar_transacao(valor=400, data="2026-11-20")
    criar_transacao(valor=999, data="2026-10-20")  # outro mês, não conta

    [meta] = cliente.get("/metas?mes=2026-11").json()
    assert meta["categoria"]["nome"] == "Alimentação"
    assert (meta["gasto"], meta["restante"], meta["percentual"]) == (600.0, 200.0, 75.0)


def test_compra_no_cartao_conta_na_meta(cliente, categorias, criar_transacao):
    cartao = cliente.post(
        "/cartoes", json={"nome": "Cartão", "limite": 1000, "dia_fechamento": 3, "dia_vencimento": 10}
    ).json()
    cliente.post("/metas", json={"categoria_id": categorias["Alimentação"], "limite_mensal": 100})
    criar_transacao(valor=150, data="2026-11-15", cartao_id=cartao["id"])

    [meta] = cliente.get("/metas?mes=2026-11").json()
    assert meta["restante"] == -50.0
    assert meta["percentual"] == 150.0


def test_metas_mais_apertadas_aparecem_primeiro(cliente, categorias, criar_transacao):
    cliente.post("/metas", json={"categoria_id": categorias["Alimentação"], "limite_mensal": 1000})
    cliente.post("/metas", json={"categoria_id": categorias["Lazer"], "limite_mensal": 100})
    criar_transacao(valor=100, data="2026-11-05")
    criar_transacao(valor=90, data="2026-11-05", categoria_id=categorias["Lazer"])

    nomes = [m["categoria"]["nome"] for m in cliente.get("/metas?mes=2026-11").json()]
    assert nomes == ["Lazer", "Alimentação"]


def test_meta_so_para_despesa_e_uma_por_categoria(cliente, categorias):
    assert cliente.post("/metas", json={"categoria_id": categorias["Salário"], "limite_mensal": 10}).status_code == 422
    assert cliente.post("/metas", json={"categoria_id": categorias["Lazer"], "limite_mensal": 10}).status_code == 201
    assert cliente.post("/metas", json={"categoria_id": categorias["Lazer"], "limite_mensal": 20}).status_code == 409


def test_edita_e_exclui_meta(cliente, categorias):
    meta = cliente.post("/metas", json={"categoria_id": categorias["Lazer"], "limite_mensal": 100}).json()
    assert cliente.patch(f"/metas/{meta['id']}", json={"limite_mensal": 250}).json()["limite_mensal"] == 250.0
    assert cliente.delete(f"/metas/{meta['id']}").status_code == 204
    assert cliente.get("/metas").json() == []


def test_meta_de_outra_pessoa(cliente, outro_cliente, categorias):
    meta = cliente.post("/metas", json={"categoria_id": categorias["Lazer"], "limite_mensal": 100}).json()
    assert outro_cliente.delete(f"/metas/{meta['id']}").status_code == 404
    assert outro_cliente.get("/metas").json() == []
