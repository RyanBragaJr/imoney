from datetime import date

import pytest


@pytest.fixture
def novembro(criar_transacao, categorias):
    """Um mês de exemplo, com os totais calculados à mão nos comentários."""
    criar_transacao(descricao="Salário", tipo="receita", categoria_id=categorias["Salário"], valor=3000, data="2026-11-05")
    criar_transacao(descricao="Freela", tipo="receita", categoria_id=categorias["Freelance"], valor=500.50, data="2026-11-20")
    criar_transacao(descricao="Aluguel", categoria_id=categorias["Moradia"], valor=1200, data="2026-11-10")
    criar_transacao(descricao="Mercado", categoria_id=categorias["Alimentação"], valor=600.25, data="2026-11-12")
    criar_transacao(descricao="Lanche", categoria_id=categorias["Alimentação"], valor=199.75, data="2026-11-30")
    # receitas = 3500.50 | despesas = 2000.00 | Moradia 1200 (60%) | Alimentação 800 (40%)
    criar_transacao(descricao="Mês passado", categoria_id=categorias["Lazer"], valor=100, data="2026-10-31")


def test_resumo_do_mes(cliente, novembro):
    resumo = cliente.get("/dashboard/resumo", params={"mes": "2026-11"}).json()
    assert resumo == {
        "mes": "2026-11",
        "receitas": 3500.5,
        "despesas": 2000.0,
        "saldo": 1500.5,
        "quantidade_transacoes": 5,
        "saldo_acumulado": 1400.5,  # inclui a despesa de outubro
    }


def test_resumo_sem_mes_usa_o_mes_atual(cliente, criar_transacao):
    criar_transacao(valor=42, data=date.today().isoformat())
    resumo = cliente.get("/dashboard/resumo").json()
    assert resumo["mes"] == date.today().strftime("%Y-%m")
    assert resumo["despesas"] == 42


def test_resumo_de_mes_vazio_da_zero(cliente):
    resumo = cliente.get("/dashboard/resumo", params={"mes": "2020-01"}).json()
    assert resumo["receitas"] == resumo["despesas"] == resumo["saldo"] == 0
    assert resumo["quantidade_transacoes"] == 0


@pytest.mark.parametrize("mes", ["2026-13", "2026-1", "novembro", "11-2026"])
def test_mes_em_formato_errado(cliente, mes):
    assert cliente.get("/dashboard/resumo", params={"mes": mes}).status_code == 422


def test_gastos_por_categoria(cliente, novembro):
    categorias = cliente.get("/dashboard/por-categoria", params={"mes": "2026-11"}).json()
    assert [(c["nome"], c["total"], c["percentual"]) for c in categorias] == [
        ("Moradia", 1200.0, 60.0),
        ("Alimentação", 800.0, 40.0),
    ]
    assert categorias[0]["cor"].startswith("#")


def test_receitas_por_categoria(cliente, novembro):
    categorias = cliente.get("/dashboard/por-categoria", params={"mes": "2026-11", "tipo": "receita"}).json()
    assert [c["nome"] for c in categorias] == ["Salário", "Freelance"]


def test_evolucao_preenche_meses_vazios(cliente, novembro):
    meses = cliente.get("/dashboard/evolucao", params={"meses": 4, "ate": "2026-12"}).json()
    assert meses == [
        {"mes": "2026-09", "receitas": 0.0, "despesas": 0.0, "saldo": 0.0},
        {"mes": "2026-10", "receitas": 0.0, "despesas": 100.0, "saldo": -100.0},
        {"mes": "2026-11", "receitas": 3500.5, "despesas": 2000.0, "saldo": 1500.5},
        {"mes": "2026-12", "receitas": 0.0, "despesas": 0.0, "saldo": 0.0},
    ]


def test_evolucao_atravessa_a_virada_do_ano(cliente):
    meses = cliente.get("/dashboard/evolucao", params={"meses": 3, "ate": "2027-01"}).json()
    assert [m["mes"] for m in meses] == ["2026-11", "2026-12", "2027-01"]


def test_dashboard_so_conta_os_dados_da_propria_pessoa(cliente, outro_cliente, novembro):
    resumo = outro_cliente.get("/dashboard/resumo", params={"mes": "2026-11"}).json()
    assert resumo["receitas"] == resumo["despesas"] == 0
    assert outro_cliente.get("/dashboard/por-categoria", params={"mes": "2026-11"}).json() == []


def test_dashboard_exige_login(anonimo):
    assert anonimo.get("/dashboard/resumo").status_code == 401
