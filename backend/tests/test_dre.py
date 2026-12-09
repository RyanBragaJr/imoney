"""DRE simplificada: receitas e despesas do ano por categoria, mês a mês, e o resultado."""

import io

from openpyxl import load_workbook


def lancar_ano(criar_transacao, categorias):
    receita = {"tipo": "receita"}
    criar_transacao(valor=3000, data="2026-01-05", categoria_id=categorias["Salário"], **receita)
    criar_transacao(valor=500, data="2026-02-10", categoria_id=categorias["Freelance"], pago=False, **receita)
    criar_transacao(valor=100, data="2026-01-08")
    criar_transacao(valor=50.5, data="2026-01-20")
    criar_transacao(valor=30, data="2026-02-03", categoria_id=categorias["Transporte"])
    criar_transacao(valor=999, data="2025-12-31")  # outro ano: fica de fora


def test_dre_soma_por_categoria_e_mes(cliente, criar_transacao, categorias):
    lancar_ano(criar_transacao, categorias)
    dre = cliente.get("/dashboard/dre", params={"ano": 2026}).json()

    def resumo(linha):
        return linha["nome"], linha["meses"][:3], linha["total"]

    assert [resumo(l) for l in dre["receitas"]] == [("Salário", [3000, 0, 0], 3000), ("Freelance", [0, 500, 0], 500)]
    assert [resumo(l) for l in dre["despesas"]] == [("Alimentação", [150.5, 0, 0], 150.5), ("Transporte", [0, 30, 0], 30)]
    assert resumo(dre["receita_bruta"]) == ("Receita bruta", [3000, 500, 0], 3500)
    assert resumo(dre["resultado"]) == ("(=) Resultado", [2849.5, 470, 0], 3319.5)
    assert len(dre["resultado"]["meses"]) == 12


def test_dre_de_ano_vazio_e_tudo_zero(cliente):
    dre = cliente.get("/dashboard/dre", params={"ano": 2030}).json()
    assert dre["receitas"] == dre["despesas"] == []
    assert dre["resultado"]["meses"] == [0] * 12


def test_dre_no_excel(cliente, criar_transacao, categorias):
    lancar_ano(criar_transacao, categorias)
    resposta = cliente.get("/planilha/dre", params={"ano": 2026})
    assert resposta.status_code == 200
    aba = load_workbook(io.BytesIO(resposta.content))["DRE 2026"]

    linhas = [[celula.value for celula in linha] for linha in aba.iter_rows()]
    assert linhas[0][:3] == [None, "jan", "fev"] and linhas[0][-1] == "Total"
    assert [linha[0] for linha in linhas[1:]] == [
        "Receita bruta", "Salário", "Freelance", "(−) Despesas", "Alimentação", "Transporte", "(=) Resultado", "Margem",
    ]
    assert linhas[-2][1:3] == [2849.5, 470] and linhas[-2][-1] == 3319.5
    assert linhas[-1][1] == 0.9498 and linhas[-1][3] is None  # sem receita em março, sem margem
    assert aba["A2"].font.bold and aba["A3"].alignment.indent == 1
