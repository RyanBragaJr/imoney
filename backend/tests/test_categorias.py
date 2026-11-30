def test_api_no_ar(anonimo):
    assert anonimo.get("/saude").json() == {"status": "ok"}


def test_banco_novo_vem_com_categorias_padrao(cliente):
    categorias = cliente.get("/categorias").json()
    nomes = {c["nome"] for c in categorias}
    assert {"Salário", "Alimentação", "Moradia", "Outros"} <= nomes
    assert len(categorias) == 10


def test_filtra_categorias_por_tipo(cliente):
    receitas = cliente.get("/categorias", params={"tipo": "receita"}).json()
    assert receitas and all(c["tipo"] == "receita" for c in receitas)


def test_cria_categoria(cliente):
    resposta = cliente.post("/categorias", json={"nome": "  Pets  ", "tipo": "despesa", "cor": "#123abc"})
    assert resposta.status_code == 201
    assert resposta.json() | {"id": 0} == {"id": 0, "nome": "Pets", "tipo": "despesa", "cor": "#123abc", "icone": "etiqueta"}


def test_nao_deixa_categoria_repetida_no_mesmo_tipo(cliente):
    resposta = cliente.post("/categorias", json={"nome": "alimentação", "tipo": "despesa"})
    assert resposta.status_code == 409


def test_mesmo_nome_em_tipos_diferentes_pode(cliente):
    resposta = cliente.post("/categorias", json={"nome": "Outros", "tipo": "receita"})
    assert resposta.status_code == 201


def test_recusa_cor_invalida(cliente):
    resposta = cliente.post("/categorias", json={"nome": "Pets", "tipo": "despesa", "cor": "azul"})
    assert resposta.status_code == 422


def test_renomeia_categoria(cliente, categorias):
    resposta = cliente.patch(f"/categorias/{categorias['Lazer']}", json={"nome": "Diversão"})
    assert resposta.status_code == 200
    assert resposta.json()["nome"] == "Diversão"


def test_exclui_categoria_sem_uso(cliente, categorias):
    assert cliente.delete(f"/categorias/{categorias['Lazer']}").status_code == 204
    assert "Lazer" not in {c["nome"] for c in cliente.get("/categorias").json()}


def test_nao_exclui_categoria_em_uso(cliente, categorias, criar_transacao):
    criar_transacao(categoria_id=categorias["Alimentação"])
    resposta = cliente.delete(f"/categorias/{categorias['Alimentação']}")
    assert resposta.status_code == 409
    assert "em uso" in resposta.json()["detail"]


def test_categoria_inexistente_da_404(cliente):
    assert cliente.patch("/categorias/9999", json={"nome": "X"}).status_code == 404
    assert cliente.delete("/categorias/9999").status_code == 404
