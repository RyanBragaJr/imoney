import os

# Os testes usam um banco SQLite em memória: rápido e sem mexer no banco de verdade.
# Para rodar num MySQL (como no CI), use IMONEY_TESTE_DATABASE_URL apontando para um banco SÓ de
# teste: cada teste apaga todas as tabelas. Nunca vem do IMONEY_DATABASE_URL, que pode ser o real.
# Precisa ser definido antes de importar o app, que lê a configuração ao carregar.
os.environ["IMONEY_DATABASE_URL"] = os.environ.get("IMONEY_TESTE_DATABASE_URL") or "sqlite://"
os.environ["IMONEY_JWT_SEGREDO"] = "segredo-so-dos-testes-com-mais-de-32-bytes"  # para os testes não criarem um .env

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.routers.auth import falhas_de_login  # noqa: E402
from app.seed import config_alembic  # noqa: E402


@pytest.fixture
def banco():
    """Cada teste começa com o banco zerado (e sem tentativas de login erradas guardadas).
    Aqui as tabelas saem direto dos modelos, que é mais rápido; as migrações têm teste próprio."""
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    # Marca como "já na última migração", senão o app, ao abrir, aplicaria as migrações por cima
    command.stamp(config_alembic(), "head")
    falhas_de_login.clear()


def cadastrar(cliente: TestClient, nome: str, email: str, senha: str = "senha-de-teste") -> dict:
    resposta = cliente.post("/auth/cadastro", json={"nome": nome, "email": email, "senha": senha})
    assert resposta.status_code == 201, resposta.text
    return resposta.json()


@pytest.fixture
def anonimo(banco):
    """Cliente sem login."""
    with TestClient(app) as cliente:
        yield cliente


@pytest.fixture
def cliente(banco):
    """Cliente já logado como Ana (a maioria dos testes usa este)."""
    with TestClient(app) as cliente:
        token = cadastrar(cliente, "Ana", "ana@email.com")["access_token"]
        cliente.headers["Authorization"] = f"Bearer {token}"
        yield cliente


@pytest.fixture
def outro_cliente(cliente):
    """Um segundo usuário (Bruno), para conferir que um não enxerga os dados do outro."""
    with TestClient(app) as outro:
        token = cadastrar(outro, "Bruno", "bruno@email.com")["access_token"]
        outro.headers["Authorization"] = f"Bearer {token}"
        yield outro


@pytest.fixture
def categorias(cliente):
    """Dicionário nome -> id das categorias padrão da Ana."""
    return {c["nome"]: c["id"] for c in cliente.get("/categorias").json()}


@pytest.fixture
def criar_transacao(cliente, categorias):
    """Atalho para criar transações nos testes, com valores padrão que dá para sobrescrever."""

    def criar(**campos):
        dados = {
            "descricao": "Mercado",
            "valor": 100,
            "tipo": "despesa",
            "data": "2026-11-10",
            "categoria_id": categorias["Alimentação"],
        } | campos
        resposta = cliente.post("/transacoes", json=dados)
        assert resposta.status_code == 201, resposta.text
        return resposta.json()

    return criar
