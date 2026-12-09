import io
from datetime import date

from openpyxl import Workbook, load_workbook

from app.routers.planilha import COLUNAS, COLUNAS_EXTRAS


def planilha_xlsx(*linhas) -> bytes:
    planilha = Workbook()
    aba = planilha.active
    aba.title = "Transações"
    aba.append(COLUNAS)
    for linha in linhas:
        aba.append(list(linha))
    arquivo = io.BytesIO()
    planilha.save(arquivo)
    return arquivo.getvalue()


def importar(cliente, conteudo: bytes, nome: str = "dados.xlsx", confirmar: bool = False):
    return cliente.post(
        f"/planilha/importar?confirmar={str(confirmar).lower()}", files={"arquivo": (nome, conteudo)}
    )


def total_de_transacoes(cliente) -> int:
    return int(cliente.get("/transacoes").headers["X-Total-Count"])


def test_modelo_tem_o_cabecalho_e_as_listas_da_pessoa(cliente):
    resposta = cliente.get("/planilha/modelo")
    assert resposta.status_code == 200
    planilha = load_workbook(io.BytesIO(resposta.content))
    assert [c.value for c in planilha["Transações"][1]] == COLUNAS + COLUNAS_EXTRAS[:2]
    assert "Alimentação" in [c.value for c in planilha["Listas"]["B"]]
    assert "Carteira" in [c.value for c in planilha["Listas"]["C"]]
    assert len(planilha["Transações"].data_validations.dataValidation) == 7


def test_previa_aponta_o_erro_de_cada_linha_e_nao_grava_nada(cliente):
    conteudo = planilha_xlsx(
        (date(2026, 11, 10), "Mercado", 150.5, "despesa", "Alimentação", "Carteira"),
        ("10/11/2026", "Salário", "3.500,00", "Receita", "Salário", None),
        ("31/02/2026", "X", 10, "despesa", "Alimentação", None),
        ("10/11/2026", "Y", 10, "despesa", "Inexistente", None),
        ("10/11/2026", "Z", 10, "receita", "Alimentação", None),
        ("10/11/2026", "W", 0, "despesa", "Alimentação", None),
    )
    resultado = importar(cliente, conteudo).json()

    assert (resultado["novas"], resultado["com_erro"], resultado["importadas"]) == (2, 4, 0)
    erros = {linha["linha"]: linha["erro"] for linha in resultado["linhas"] if linha["erro"]}
    assert 'Data "31/02/2026" inválida' in erros[4]
    assert 'categoria "Inexistente" não existe' in erros[5]
    assert "é de despesa, mas a transação é de receita" in erros[6]
    assert "maior que zero" in erros[7]
    assert resultado["linhas"][0]["celulas"][:3] == ["10/11/2026", "Mercado", "150,50"]
    assert total_de_transacoes(cliente) == 0

    # Com erro, confirmar não importa nem as linhas boas
    assert importar(cliente, conteudo, confirmar=True).status_code == 422
    assert total_de_transacoes(cliente) == 0


def test_importa_tudo_e_a_segunda_vez_nao_duplica(cliente):
    conteudo = planilha_xlsx(
        (date(2026, 11, 10), "Mercado", 150.5, "despesa", "Alimentação", "Carteira"),
        ("10/11/2026", "Salário", "3.500,00", "receita", "Salário", None),
    )
    assert importar(cliente, conteudo, confirmar=True).json()["importadas"] == 2
    assert sorted(t["valor"] for t in cliente.get("/transacoes").json()) == [150.5, 3500.0]

    de_novo = importar(cliente, conteudo, confirmar=True).json()
    assert (de_novo["repetidas"], de_novo["importadas"]) == (2, 0)
    assert total_de_transacoes(cliente) == 2


def test_csv_salvo_pelo_excel_em_portugues(cliente):
    conteudo = "Data;Descrição;Valor;Tipo;Categoria;Conta ou cartão\r\n05/11/2026;Café;1.234,56;despesa;Alimentação;\r\n"
    resposta = importar(cliente, conteudo.encode("cp1252"), nome="extrato.CSV", confirmar=True)
    assert resposta.json()["importadas"] == 1
    assert cliente.get("/transacoes").json()[0]["valor"] == 1234.56


def test_backup_volta_pelo_importar_e_texto_nunca_vira_formula(cliente, criar_transacao, categorias):
    # Conta e cartão com o mesmo nome, como acontece com bancos digitais
    conta = cliente.post("/contas", json={"nome": "Nubank"}).json()
    cartao = cliente.post(
        "/cartoes", json={"nome": "Nubank", "limite": 1000, "dia_fechamento": 3, "dia_vencimento": 10}
    ).json()
    criar_transacao(descricao='=HYPERLINK("http://exemplo.com")', conta_id=conta["id"])
    criar_transacao(descricao="Cinema", categoria_id=categorias["Lazer"], cartao_id=cartao["id"])

    resposta = cliente.get("/planilha/backup")
    assert resposta.status_code == 200
    planilha = load_workbook(io.BytesIO(resposta.content))
    transacoes = planilha["Transações"]
    assert transacoes["B2"].data_type == "s"
    assert transacoes["B2"].value.startswith("=HYPERLINK")
    assert {transacoes["F2"].value, transacoes["F3"].value} == {"Nubank", "Nubank (cartão)"}
    assert set(planilha.sheetnames) >= {"Categorias", "Contas", "Cartões", "Metas", "Pagamentos de fatura"}

    de_volta = importar(cliente, resposta.content).json()
    assert (de_volta["repetidas"], de_volta["novas"], de_volta["com_erro"]) == (2, 0, 0)


def test_so_enxerga_as_proprias_contas(cliente, outro_cliente):
    cliente.post("/contas", json={"nome": "Nubank"})
    conteudo = planilha_xlsx(("10/11/2026", "Mercado", 10, "despesa", "Alimentação", "Nubank"))
    resultado = importar(outro_cliente, conteudo).json()
    assert 'Não achei a conta ou o cartão "Nubank"' in resultado["linhas"][0]["erro"]


def test_recusa_arquivos_estranhos(cliente):
    assert importar(cliente, b"oi", nome="notas.txt").status_code == 422
    assert importar(cliente, b"nao sou um zip", nome="falso.xlsx").status_code == 422
    assert importar(cliente, b"a" * (2 * 1024 * 1024 + 1), nome="grande.csv").status_code == 413
    sem_cabecalho = "10/11/2026;Mercado;10;despesa;Alimentação;\r\n".encode()
    assert "cabeçalho" in importar(cliente, sem_cabecalho, nome="x.csv").json()["detail"]


def test_backup_traz_pago_cliente_e_quem_lancou(cliente, criar_transacao):
    criar_transacao(descricao="Boleto do aluguel", pago=False, contraparte="Imobiliária Centro")

    aba = load_workbook(io.BytesIO(cliente.get("/planilha/backup").content))["Transações"]
    assert [celula.value for celula in aba[1]] == COLUNAS + COLUNAS_EXTRAS
    assert [celula.value for celula in aba[2]][6:] == ["não", "Imobiliária Centro", "Ana"]


def test_importa_pago_e_cliente_e_aceita_planilha_antiga(cliente):
    conteudo = planilha_xlsx(
        (date(2026, 11, 10), "Aluguel da sala", 1200, "despesa", "Moradia", "", "não", "Imobiliária Centro"),
        (date(2026, 11, 11), "Mercado", 50, "despesa", "Alimentação"),  # só as 6 colunas antigas
    )
    assert importar(cliente, conteudo, confirmar=True).json()["importadas"] == 2

    pendentes = cliente.get("/transacoes?pago=false").json()
    assert [(t["descricao"], t["contraparte"]) for t in pendentes] == [("Aluguel da sala", "Imobiliária Centro")]


def test_pago_invalido_e_compra_no_cartao_pendente_viram_erro_na_linha(cliente):
    cliente.post("/cartoes", json={"nome": "Visa", "limite": 1000, "dia_fechamento": 3, "dia_vencimento": 10})
    conteudo = planilha_xlsx(
        (date(2026, 11, 10), "Luz", 90, "despesa", "Moradia", "", "talvez"),
        (date(2026, 11, 10), "Cinema", 40, "despesa", "Lazer", "Visa (cartão)", "não"),
    )
    erros = [linha["erro"] for linha in importar(cliente, conteudo).json()["linhas"]]
    assert erros == ['Pago precisa ser "sim" ou "não"', "Compra no cartão não fica pendente: ela entra na fatura"]


def test_backup_de_um_espaco_entra_em_outro_com_as_contas_em_aberto(cliente, outro_cliente, criar_transacao):
    criar_transacao(descricao="Boleto do aluguel", pago=False, contraparte="Imobiliária Centro")
    criar_transacao(descricao="Mercado")
    backup = cliente.get("/planilha/backup").content

    assert importar(outro_cliente, backup, confirmar=True).json()["importadas"] == 2
    pendentes = outro_cliente.get("/transacoes?pago=false").json()
    assert [(t["descricao"], t["contraparte"]) for t in pendentes] == [("Boleto do aluguel", "Imobiliária Centro")]
