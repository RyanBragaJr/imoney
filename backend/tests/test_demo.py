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
        assert sessao.scalar(select(func.count()).select_from(Espaco)) == 2  # pessoal e empresa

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


def test_demo_tem_empresa_com_contas_em_aberto(anonimo):
    with SessaoLocal() as sessao:
        criar_demo(sessao, hoje=HOJE)
    token = anonimo.post("/auth/login", data={"username": EMAIL, "password": SENHA}).json()["access_token"]
    anonimo.headers["Authorization"] = f"Bearer {token}"

    empresa = next(e for e in anonimo.get("/espacos").json() if e["tipo"] == "empresa")
    anonimo.headers["X-Espaco"] = str(empresa["id"])
    membros = [(m["papel"]) for m in anonimo.get(f"/espacos/{empresa['id']}/membros").json()]
    assert membros == ["dono", "leitor", "editor"]
    # Quem lançou: as despesas vêm do financeiro, as vendas do dono
    autores = {t["criado_por"]["nome"] for t in anonimo.get("/transacoes", params={"limite": 200}).json()}
    assert autores == {"Ryan Amorim", "Júlia Martins (financeiro)"}

    # Sempre há algo vencido dos dois lados, e as contas da empresa terminam no positivo
    pendentes = anonimo.get("/dashboard/pendentes").json()
    assert pendentes["a_pagar"]["quantidade_vencida"] >= 1 and pendentes["a_receber"]["quantidade_vencida"] >= 1
    contas = anonimo.get("/contas").json()
    assert all(c["saldo_atual"] > 0 for c in contas), contas
    evolucao = anonimo.get("/dashboard/evolucao?meses=6&ate=2026-11").json()
    assert all(m["receitas"] > m["despesas"] > 0 for m in evolucao), evolucao  # a empresa da demo dá lucro todo mês
