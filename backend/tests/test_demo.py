"""A conta de demonstração precisa sair coerente: é a primeira coisa que alguém vê no projeto."""

from datetime import date

from sqlalchemy import func, select

from app.database import SessaoLocal
from app.demo import EMAIL, SENHA, criar_demo
from app.models import Espaco

HOJE = date(2026, 11, 30)


def test_demo_cria_conta_coerente(anonimo):
    with SessaoLocal() as sessao:
        criar_demo(sessao, hoje=HOJE)
        # Rodar de novo recria a mesma conta, sem duplicar nem deixar o espaço antigo órfão
        criar_demo(sessao, hoje=HOJE)
        assert sessao.scalar(select(func.count()).select_from(Espaco)) == 1

    token = anonimo.post("/auth/login", data={"username": EMAIL, "password": SENHA}).json()["access_token"]
    anonimo.headers["Authorization"] = f"Bearer {token}"

    contas = {c["nome"]: c for c in anonimo.get("/contas").json()}
    assert set(contas) == {"Nubank", "Inter", "Poupança", "Carteira"}
    assert all(c["saldo_previsto"] > 0 for c in contas.values()), "nenhuma conta deve ficar no negativo"

    evolucao = anonimo.get("/dashboard/evolucao?meses=6&ate=2026-11").json()
    assert all(m["receitas"] > 0 and m["despesas"] > 0 for m in evolucao)

    # Faturas já vencidas foram pagas; a do Nubank que vence em dezembro ainda está aberta
    cartoes = {c["nome"]: c for c in anonimo.get("/cartoes").json()}
    nubank = cartoes["Cartão Nubank"]["id"]
    assert anonimo.get(f"/cartoes/{nubank}/faturas/2026-11").json()["status"] == "paga"
    assert len(anonimo.get("/metas?mes=2026-11").json()) == 4
