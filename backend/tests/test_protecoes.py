"""Proteções para uso de verdade: limite de tentativas de login, cadastro fechado e chave de login."""

from app.config import Configuracoes, config
from app.routers.auth import MAX_FALHAS

ANA_ERRADA = {"username": "ana@email.com", "password": "senha-errada"}
ANA_CERTA = {"username": "ana@email.com", "password": "senha-de-teste"}


def test_bloqueia_depois_de_muitas_senhas_erradas(cliente, anonimo):
    for _ in range(MAX_FALHAS):
        assert anonimo.post("/auth/login", data=ANA_ERRADA).status_code == 401

    # Nem a senha certa entra enquanto o bloqueio vale
    resposta = anonimo.post("/auth/login", data=ANA_CERTA)
    assert resposta.status_code == 429
    assert 0 < int(resposta.headers["Retry-After"]) <= 15 * 60
    assert "Muitas tentativas" in resposta.json()["detail"]


def test_bloqueio_e_por_email(cliente, outro_cliente, anonimo):
    for _ in range(MAX_FALHAS):
        anonimo.post("/auth/login", data=ANA_ERRADA)
    bruno = {"username": "bruno@email.com", "password": "senha-de-teste"}
    assert anonimo.post("/auth/login", data=bruno).status_code == 200


def test_acertar_a_senha_zera_as_tentativas(cliente, anonimo):
    for _ in range(MAX_FALHAS - 1):
        anonimo.post("/auth/login", data=ANA_ERRADA)
    assert anonimo.post("/auth/login", data=ANA_CERTA).status_code == 200
    for _ in range(MAX_FALHAS - 1):
        assert anonimo.post("/auth/login", data=ANA_ERRADA).status_code == 401


def test_cadastro_fechado(anonimo, monkeypatch):
    monkeypatch.setattr(config, "cadastro_aberto", False)
    resposta = anonimo.post("/auth/cadastro", json={"nome": "Eva", "email": "eva@email.com", "senha": "senha-de-teste"})
    assert resposta.status_code == 403


def test_sem_chave_cria_uma_aleatoria_e_guarda_no_env(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    monkeypatch.delenv("IMONEY_JWT_SEGREDO")

    primeira = Configuracoes().jwt_segredo
    assert len(primeira) >= 40
    assert "IMONEY_JWT_SEGREDO=" in (tmp_path / ".env").read_text(encoding="utf-8")
    # Na próxima subida a chave é lida do .env, então os logins continuam valendo
    assert Configuracoes().jwt_segredo == primeira


def test_cadastro_e_convite_nao_servem_para_testar_uma_lista_de_emails(cliente, anonimo):
    # 5 "esse e-mail já tem conta" seguidos bloqueiam o cadastro daquele endereço, até com e-mail novo
    for _ in range(MAX_FALHAS):
        repetido = {"nome": "Ana", "email": "ana@email.com", "senha": "senha-de-teste"}
        assert anonimo.post("/auth/cadastro", json=repetido).status_code == 409
    novo = {"nome": "Caio", "email": "caio@email.com", "senha": "senha-de-teste"}
    assert anonimo.post("/auth/cadastro", json=novo).status_code == 429

    # O mesmo no convite: 5 e-mails sem conta e o dono precisa esperar
    empresa = cliente.post("/espacos", json={"nome": "Loja da Ana"}).json()["id"]
    for numero in range(MAX_FALHAS):
        convite = {"email": f"ninguem{numero}@email.com", "papel": "leitor"}
        assert cliente.post(f"/espacos/{empresa}/membros", json=convite).status_code == 404
    convite = {"email": "outro@email.com", "papel": "leitor"}
    assert cliente.post(f"/espacos/{empresa}/membros", json=convite).status_code == 429
