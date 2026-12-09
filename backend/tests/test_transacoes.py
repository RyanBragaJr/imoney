import pytest


def test_cria_transacao(cliente, categorias):
    resposta = cliente.post("/transacoes", json={
        "descricao": "  Salário de novembro ",
        "valor": 3500.5,
        "tipo": "receita",
        "data": "2026-11-05",
        "categoria_id": categorias["Salário"],
    })
    assert resposta.status_code == 201
    corpo = resposta.json()
    assert corpo["descricao"] == "Salário de novembro"
    assert corpo["valor"] == 3500.5
    assert corpo["categoria"]["nome"] == "Salário"


@pytest.mark.parametrize("campos", [
    {"valor": 0},
    {"valor": -10},
    {"valor": 10.555},          # mais de 2 casas decimais
    {"descricao": "   "},       # vazio depois de tirar os espaços
    {"tipo": "transferência"},  # tipo que não existe
    {"data": "31/12/2026"},     # formato de data errado
])
def test_recusa_dados_invalidos(cliente, categorias, campos):
    dados = {"descricao": "X", "valor": 10, "tipo": "despesa", "data": "2026-11-10",
             "categoria_id": categorias["Alimentação"]} | campos
    assert cliente.post("/transacoes", json=dados).status_code == 422


def test_recusa_categoria_inexistente(cliente):
    resposta = cliente.post("/transacoes", json={
        "descricao": "X", "valor": 10, "tipo": "despesa", "data": "2026-11-10", "categoria_id": 9999,
    })
    assert resposta.status_code == 422


def test_recusa_categoria_de_outro_tipo(cliente, categorias):
    resposta = cliente.post("/transacoes", json={
        "descricao": "X", "valor": 10, "tipo": "despesa", "data": "2026-11-10",
        "categoria_id": categorias["Salário"],
    })
    assert resposta.status_code == 422
    assert "é de receita" in resposta.json()["detail"]


def test_guarda_centavos_sem_arredondar_errado(cliente, criar_transacao):
    # Dinheiro fica em Numeric(12, 2) no banco, então os centavos voltam exatamente como foram enviados
    transacao = criar_transacao(valor=19.99)
    assert cliente.get(f"/transacoes/{transacao['id']}").json()["valor"] == 19.99


def test_lista_da_mais_recente_para_a_mais_antiga(cliente, criar_transacao):
    criar_transacao(descricao="Antiga", data="2026-10-01")
    criar_transacao(descricao="Nova", data="2026-11-20")
    criar_transacao(descricao="Meio", data="2026-11-01")
    descricoes = [t["descricao"] for t in cliente.get("/transacoes").json()]
    assert descricoes == ["Nova", "Meio", "Antiga"]


def test_filtros_da_listagem(cliente, categorias, criar_transacao):
    criar_transacao(descricao="Mercado do mês", data="2026-11-03")
    criar_transacao(descricao="Uber", categoria_id=categorias["Transporte"], data="2026-11-15")
    criar_transacao(descricao="Salário", tipo="receita", categoria_id=categorias["Salário"], data="2026-10-05")

    def descricoes(**filtros):
        return [t["descricao"] for t in cliente.get("/transacoes", params=filtros).json()]

    assert descricoes(tipo="receita") == ["Salário"]
    assert descricoes(categoria_id=categorias["Transporte"]) == ["Uber"]
    assert descricoes(inicio="2026-11-01", fim="2026-11-30") == ["Uber", "Mercado do mês"]
    assert descricoes(busca="mercado") == ["Mercado do mês"]


def test_paginacao_e_total_no_cabecalho(cliente, criar_transacao):
    for dia in range(1, 8):
        criar_transacao(descricao=f"Dia {dia}", data=f"2026-11-0{dia}")
    resposta = cliente.get("/transacoes", params={"limite": 3, "deslocamento": 3})
    assert resposta.headers["X-Total-Count"] == "7"
    assert [t["descricao"] for t in resposta.json()] == ["Dia 4", "Dia 3", "Dia 2"]


def test_atualiza_so_os_campos_enviados(cliente, criar_transacao):
    transacao = criar_transacao(descricao="Mercado", valor=100)
    resposta = cliente.patch(f"/transacoes/{transacao['id']}", json={"valor": 120.75})
    assert resposta.status_code == 200
    assert resposta.json()["valor"] == 120.75
    assert resposta.json()["descricao"] == "Mercado"


def test_atualizacao_confere_tipo_e_categoria(cliente, categorias, criar_transacao):
    transacao = criar_transacao()  # despesa em Alimentação
    # Virar receita sem trocar a categoria não pode
    assert cliente.patch(f"/transacoes/{transacao['id']}", json={"tipo": "receita"}).status_code == 422
    # Virar receita trocando para uma categoria de receita pode
    resposta = cliente.patch(f"/transacoes/{transacao['id']}",
                             json={"tipo": "receita", "categoria_id": categorias["Freelance"]})
    assert resposta.status_code == 200
    assert resposta.json()["categoria"]["nome"] == "Freelance"


def test_exclui_transacao(cliente, criar_transacao):
    transacao = criar_transacao()
    assert cliente.delete(f"/transacoes/{transacao['id']}").status_code == 204
    assert cliente.get(f"/transacoes/{transacao['id']}").status_code == 404


def test_transacao_inexistente_da_404(cliente):
    assert cliente.get("/transacoes/9999").status_code == 404
    assert cliente.patch("/transacoes/9999", json={"valor": 1}).status_code == 404
    assert cliente.delete("/transacoes/9999").status_code == 404


def test_cliente_ou_fornecedor_e_opcional_e_entra_na_busca(cliente, criar_transacao):
    assert criar_transacao(descricao="Sem fornecedor")["contraparte"] is None
    assert criar_transacao(descricao="Em branco", contraparte="   ")["contraparte"] is None
    boleto = criar_transacao(descricao="Manutenção", contraparte="  Clima Frio Refrigeração ")
    assert boleto["contraparte"] == "Clima Frio Refrigeração"

    # A busca acha pela descrição e também por quem pagou ou recebeu
    assert [t["descricao"] for t in cliente.get("/transacoes", params={"busca": "clima frio"}).json()] == ["Manutenção"]

    # Mandar vazio na edição apaga
    assert cliente.patch(f"/transacoes/{boleto['id']}", json={"contraparte": ""}).json()["contraparte"] is None
    assert cliente.patch(f"/transacoes/{boleto['id']}", json={"contraparte": "x" * 121}).status_code == 422


def test_guarda_quem_lancou(criar_transacao):
    assert criar_transacao()["criado_por"]["nome"] == "Ana"
