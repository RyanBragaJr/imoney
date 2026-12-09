"""A conta de demonstração precisa sair coerente: é a primeira coisa que alguém vê no projeto."""

import re
from datetime import date

from sqlalchemy import func, select

from app.database import SessaoLocal
from app.demo import CONSTRUTORA, EMAIL, OBRAS, SENHA, criar_demo
from app.models import Espaco

HOJE = date(2026, 11, 30)


def test_demo_cria_conta_coerente(anonimo):
    with SessaoLocal() as sessao:
        criar_demo(sessao, hoje=HOJE)
        # Rodar de novo recria a mesma conta, sem duplicar nem deixar o espaço antigo órfão
        criar_demo(sessao, hoje=HOJE)
        assert sessao.scalar(select(func.count()).select_from(Espaco)) == 3  # pessoal e as duas empresas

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


def test_demo_tem_construtora_que_recebe_por_medicao(anonimo):
    with SessaoLocal() as sessao:
        criar_demo(sessao, hoje=HOJE)
    token = anonimo.post("/auth/login", data={"username": EMAIL, "password": SENHA}).json()["access_token"]
    anonimo.headers["Authorization"] = f"Bearer {token}"

    construtora = next(e for e in anonimo.get("/espacos").json() if e["nome"] == CONSTRUTORA)
    anonimo.headers["X-Espaco"] = str(construtora["id"])
    assert [m["papel"] for m in anonimo.get(f"/espacos/{construtora['id']}/membros").json()] == ["dono", "leitor"]

    # Toda receita é medição de uma das obras, pelo preço do m² combinado com aquela construtora
    preco = {nome: valor for nome, valor, *_ in OBRAS}
    medicoes = anonimo.get("/transacoes", params={"tipo": "receita", "limite": 200}).json()
    assert len(medicoes) >= 4 * 6
    for medicao in medicoes:
        metros = int(re.search(r"(\d+) m²", medicao["descricao"]).group(1))
        assert medicao["valor"] == metros * preco[medicao["contraparte"]], medicao
        assert 70 <= preco[medicao["contraparte"]] <= 120

    pendentes = anonimo.get("/dashboard/pendentes").json()
    assert pendentes["a_receber"]["quantidade_vencida"] >= 1 and pendentes["a_pagar"]["quantidade_vencida"] >= 1
    assert all(c["saldo_atual"] > 0 for c in anonimo.get("/contas").json())
    evolucao = anonimo.get("/dashboard/evolucao?meses=6&ate=2026-11").json()
    # Margem de 10% a 35% em todo mês: nenhum mês da DRE da demo parece prejuízo ou exagero
    assert all(0.1 < (m["receitas"] - m["despesas"]) / m["receitas"] < 0.35 for m in evolucao), evolucao
