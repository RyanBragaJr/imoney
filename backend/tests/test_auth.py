import pytest

from app.seguranca import criar_token


def test_cadastro_devolve_token_e_usuario(anonimo):
    resposta = anonimo.post("/auth/cadastro", json={"nome": " Ryan ", "email": "Ryan@Email.com", "senha": "12345678"})
    assert resposta.status_code == 201
    corpo = resposta.json()
    assert corpo["token_type"] == "bearer" and corpo["access_token"]
    assert corpo["usuario"]["nome"] == "Ryan"
    assert corpo["usuario"]["email"] == "ryan@email.com"  # e-mail guardado em minúsculas
    assert "senha" not in str(corpo) and "hash" not in str(corpo)


def test_conta_nova_ganha_categorias_padrao(cliente):
    assert len(cliente.get("/categorias").json()) == 10


def test_nao_deixa_email_repetido(cliente):
    resposta = cliente.post("/auth/cadastro", json={"nome": "Outra Ana", "email": "ANA@email.com", "senha": "12345678"})
    assert resposta.status_code == 409


@pytest.mark.parametrize("campos", [
    {"senha": "curta"},       # menos de 8 caracteres
    {"email": "nao-e-email"},
    {"nome": "   "},
])
def test_cadastro_valida_os_campos(anonimo, campos):
    dados = {"nome": "Ryan", "email": "ryan@email.com", "senha": "12345678"} | campos
    assert anonimo.post("/auth/cadastro", json=dados).status_code == 422


def test_login_com_senha_certa(cliente, anonimo):
    resposta = anonimo.post("/auth/login", data={"username": " ANA@email.com ", "password": "senha-de-teste"})
    assert resposta.status_code == 200
    token = resposta.json()["access_token"]
    eu = anonimo.get("/auth/eu", headers={"Authorization": f"Bearer {token}"}).json()
    assert eu["email"] == "ana@email.com"


@pytest.mark.parametrize("email, senha", [
    ("ana@email.com", "senha-errada"),
    ("ninguem@email.com", "senha-de-teste"),
])
def test_login_errado_da_a_mesma_mensagem(cliente, anonimo, email, senha):
    resposta = anonimo.post("/auth/login", data={"username": email, "password": senha})
    assert resposta.status_code == 401
    assert resposta.json()["detail"] == "E-mail ou senha incorretos"


@pytest.mark.parametrize("rota", ["/auth/eu", "/categorias", "/transacoes"])
def test_rotas_protegidas_exigem_login(anonimo, rota):
    assert anonimo.get(rota).status_code == 401


def test_token_adulterado_ou_de_usuario_inexistente_nao_entra(anonimo):
    assert anonimo.get("/transacoes", headers={"Authorization": "Bearer token-inventado"}).status_code == 401
    token_de_ninguem = criar_token(9999)
    assert anonimo.get("/transacoes", headers={"Authorization": f"Bearer {token_de_ninguem}"}).status_code == 401


def test_token_vencido_nao_entra(anonimo, monkeypatch):
    from app import seguranca

    monkeypatch.setattr(seguranca.config, "jwt_minutos", -1)  # gera um token que já nasce vencido
    token = anonimo.post("/auth/cadastro", json={"nome": "Ryan", "email": "ryan@email.com", "senha": "12345678"}).json()["access_token"]
    assert anonimo.get("/auth/eu", headers={"Authorization": f"Bearer {token}"}).status_code == 401


# ------------------------------------------------- cada pessoa só vê o que é dela
def test_um_usuario_nao_ve_as_transacoes_do_outro(cliente, outro_cliente, criar_transacao):
    transacao = criar_transacao(descricao="Segredo da Ana")
    assert outro_cliente.get("/transacoes").json() == []
    assert outro_cliente.get(f"/transacoes/{transacao['id']}").status_code == 404
    assert outro_cliente.patch(f"/transacoes/{transacao['id']}", json={"valor": 1}).status_code == 404
    assert outro_cliente.delete(f"/transacoes/{transacao['id']}").status_code == 404
    # e a transação da Ana continua lá, intacta
    assert cliente.get(f"/transacoes/{transacao['id']}").json()["valor"] == 100


def test_nao_usa_categoria_de_outra_pessoa(cliente, outro_cliente, categorias):
    resposta = outro_cliente.post("/transacoes", json={
        "descricao": "X", "valor": 10, "tipo": "despesa", "data": "2026-11-10",
        "categoria_id": categorias["Alimentação"],  # categoria da Ana
    })
    assert resposta.status_code == 422
    assert outro_cliente.delete(f"/categorias/{categorias['Lazer']}").status_code == 404


def test_cada_pessoa_tem_as_proprias_categorias(cliente, outro_cliente):
    # O Bruno pode ter uma "Pets" mesmo que a Ana também tenha
    assert cliente.post("/categorias", json={"nome": "Pets", "tipo": "despesa"}).status_code == 201
    assert outro_cliente.post("/categorias", json={"nome": "Pets", "tipo": "despesa"}).status_code == 201
