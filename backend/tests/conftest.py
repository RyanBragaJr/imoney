import os

# Os testes usam um banco SQLite em memória: rápido e sem mexer no banco de verdade.
# Precisa ser definido antes de importar o app, que lê a configuração ao carregar.
os.environ["FINTRACK_DATABASE_URL"] = "sqlite://"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import inicializar_banco  # noqa: E402


@pytest.fixture
def cliente():
    """Cada teste começa com o banco zerado (só com as categorias padrão)."""
    Base.metadata.drop_all(engine)
    inicializar_banco(engine)
    with TestClient(app) as cliente:
        yield cliente


@pytest.fixture
def categorias(cliente):
    """Dicionário nome -> id das categorias padrão."""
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
