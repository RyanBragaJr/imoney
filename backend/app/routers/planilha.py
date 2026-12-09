"""Planilhas: modelo para preencher no Excel, importação com prévia e "Baixar meus dados"."""

import csv
import io
import zipfile
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from itertools import islice, zip_longest

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, UploadFile, status
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.worksheet import Worksheet
from pydantic import ValidationError
from sqlalchemy import select

from app.dependencias import EspacoAtual, Sessao, UsuarioAtual
from app.models import Cartao, Categoria, Conta, Espaco, Meta, PagamentoFatura, TipoTransacao, Transacao
from app.routers.dashboard import montar_dre
from app.routers.transacoes import conferir_pendente, resolver_origem, validar_categoria
from app.schemas import LinhaPlanilha, ResultadoImportacao, TransacaoCriar

router = APIRouter(prefix="/planilha", tags=["Planilha"])

COLUNAS = ["Data", "Descrição", "Valor", "Tipo", "Categoria", "Conta ou cartão"]
# Opcionais, depois das 6 obrigatórias: planilhas antigas (só com as 6) continuam entrando.
# "Lançado por" só sai no backup; na importação, quem importa vira o autor.
COLUNAS_EXTRAS = ["Pago", "Cliente ou fornecedor", "Lançado por"]
PAGO = {"": True, "sim": True, "s": True, "não": False, "nao": False, "n": False}
MAX_BYTES = 2 * 1024 * 1024
MAX_DESCOMPACTADO = 30 * 1024 * 1024  # um .xlsx é um zip: barra arquivos pequenos que "explodem" ao abrir
MAX_LINHAS = 2000
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
# Conta e cartão podem ter o mesmo nome (a conta Nubank e o cartão Nubank)
SUFIXO_CARTAO = " (cartão)"


def texto(valor) -> str:
    return "" if valor is None else str(valor).strip()


def do_espaco(sessao: Sessao, espaco: Espaco, modelo):
    return sessao.scalars(select(modelo).where(modelo.espaco_id == espaco.id).order_by(modelo.id)).all()


# ------------------------------------------------------------------ escrever
MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]
def nova_aba(planilha: Workbook, titulo: str, cabecalho: list[str], linhas) -> Worksheet:
    aba = planilha.create_sheet(titulo)
    aba.append(cabecalho)
    for linha in linhas:
        aba.append(list(linha))
    for coluna in aba.iter_cols():
        coluna[0].font = Font(bold=True)
        aba.column_dimensions[coluna[0].column_letter].width = 22
        for celula in coluna[1:]:
            # Texto nunca vira fórmula: uma descrição "=HYPERLINK(...)" continua sendo só texto
            if isinstance(celula.value, str):
                celula.data_type = "s"
            elif isinstance(celula.value, date):
                celula.number_format = "DD/MM/YYYY"
            elif isinstance(celula.value, Decimal):
                celula.number_format = "#,##0.00"
    aba.freeze_panes = "A2"
    return aba


def enviar_planilha(planilha: Workbook, nome: str) -> Response:
    arquivo = io.BytesIO()
    planilha.save(arquivo)
    return Response(
        arquivo.getvalue(), media_type=XLSX, headers={"Content-Disposition": f'attachment; filename="{nome}"'}
    )


def nome_da_origem(transacao: Transacao) -> str:
    if transacao.cartao is not None:
        return transacao.cartao.nome + SUFIXO_CARTAO
    return transacao.conta.nome if transacao.conta is not None else ""


@router.get("/modelo", response_class=Response)
def baixar_modelo(sessao: Sessao, espaco: EspacoAtual):
    """Planilha em branco para preencher no Excel, com listas das suas categorias, contas e cartões."""
    planilha = Workbook()
    planilha.remove(planilha.active)
    aba = nova_aba(planilha, "Transações", COLUNAS + COLUNAS_EXTRAS[:2], [])

    categorias = sorted({c.nome for c in do_espaco(sessao, espaco, Categoria)})
    origens = [c.nome for c in do_espaco(sessao, espaco, Conta)]
    origens += [c.nome + SUFIXO_CARTAO for c in do_espaco(sessao, espaco, Cartao)]
    listas = nova_aba(
        planilha, "Listas", ["Tipo", "Categoria", "Conta ou cartão"], zip_longest(["receita", "despesa"], categorias, origens)
    )
    listas.sheet_state = "hidden"

    def regra(coluna: str, ajuda: str, **opcoes) -> None:
        validacao = DataValidation(showInputMessage=True, prompt=ajuda, showErrorMessage=True, error=ajuda, **opcoes)
        validacao.add(f"{coluna}2:{coluna}{MAX_LINHAS + 1}")
        aba.add_data_validation(validacao)

    def lista(coluna: str, quantidade: int) -> str:
        return f"=Listas!${coluna}$2:${coluna}${quantidade + 1}"

    regra("A", "Dia/mês/ano, como 05/12/2026", type="date", operator="greaterThan", formula1="1")
    regra("C", "Só o número, sem R$, como 89,90", type="decimal", operator="greaterThan", formula1="0")
    regra("D", "receita ou despesa", type="list", formula1=lista("A", 2))
    if categorias:
        regra("E", "Uma das suas categorias", type="list", formula1=lista("B", len(categorias)))
    if origens:
        regra("F", "Vazio usa a primeira conta", type="list", formula1=lista("C", len(origens)), allow_blank=True)
    regra("G", "sim ou não. Vazio = sim; não = conta a pagar ou a receber", type="list", formula1='"sim,não"', allow_blank=True)
    regra("H", "Opcional, até 120 letras", type="textLength", operator="lessThanOrEqual", formula1="120", allow_blank=True)
    return enviar_planilha(planilha, "imoney-modelo.xlsx")


@router.get("/backup", response_class=Response)
def baixar_meus_dados(sessao: Sessao, espaco: EspacoAtual):
    """Tudo o que você guardou no IMoney, uma aba por assunto. A aba Transações volta pelo importar."""
    planilha = Workbook()
    planilha.remove(planilha.active)
    transacoes = sessao.scalars(
        select(Transacao).where(Transacao.espaco_id == espaco.id).order_by(Transacao.data, Transacao.id)
    ).all()
    nova_aba(
        planilha,
        "Transações",
        COLUNAS + COLUNAS_EXTRAS,
        (
            [t.data, t.descricao, t.valor, t.tipo.value, t.categoria.nome, nome_da_origem(t)]
            + ["sim" if t.pago else "não", t.contraparte, t.criado_por.nome if t.criado_por else None]
            for t in transacoes
        ),
    )
    nova_aba(
        planilha,
        "Categorias",
        ["Nome", "Tipo", "Cor", "Ícone"],
        ([c.nome, c.tipo.value, c.cor, c.icone] for c in do_espaco(sessao, espaco, Categoria)),
    )
    nova_aba(
        planilha,
        "Contas",
        ["Nome", "Tipo", "Saldo inicial", "Cor"],
        ([c.nome, c.tipo.value, c.saldo_inicial, c.cor] for c in do_espaco(sessao, espaco, Conta)),
    )
    nova_aba(
        planilha,
        "Cartões",
        ["Nome", "Limite", "Dia de fechamento", "Dia de vencimento", "Cor"],
        ([c.nome, c.limite, c.dia_fechamento, c.dia_vencimento, c.cor] for c in do_espaco(sessao, espaco, Cartao)),
    )
    nova_aba(
        planilha,
        "Metas",
        ["Categoria", "Limite por mês"],
        ([m.categoria.nome, m.limite_mensal] for m in do_espaco(sessao, espaco, Meta)),
    )
    nova_aba(
        planilha,
        "Pagamentos de fatura",
        ["Cartão", "Fatura", "Conta", "Valor", "Data"],
        ([p.cartao.nome, p.fatura, p.conta.nome, p.valor, p.data] for p in do_espaco(sessao, espaco, PagamentoFatura)),
    )
    return enviar_planilha(planilha, f"imoney-meus-dados-{date.today().isoformat()}.xlsx")


# ------------------------------------------------------------------ ler
@router.get("/dre", response_class=Response)
def baixar_dre(
    sessao: Sessao,
    espaco: EspacoAtual,
    ano: Annotated[int | None, Query(ge=2000, le=2100, description="Ano (padrão: o atual)")] = None,
):
    """A DRE do ano para o Excel (ou para o contador): uma linha por categoria, uma coluna por mês."""
    dre = montar_dre(sessao, espaco, ano or date.today().year)
    linhas, totais = [], []
    for total, categorias in ((dre.receita_bruta, dre.receitas), (dre.total_despesas, dre.despesas)):
        totais.append(len(linhas))
        linhas += [[linha.nome, *linha.meses, linha.total] for linha in (total, *categorias)]
    totais.append(len(linhas))
    linhas.append([dre.resultado.nome, *dre.resultado.meses, dre.resultado.total])
    receita = [*dre.receita_bruta.meses, dre.receita_bruta.total]
    resultado = [*dre.resultado.meses, dre.resultado.total]
    linhas.append(["Margem", *((r / b).quantize(Decimal("0.0001")) if b else None for r, b in zip(resultado, receita))])

    planilha = Workbook()
    planilha.remove(planilha.active)
    aba = nova_aba(planilha, f"DRE {dre.ano}", ["", *MESES_CURTOS, "Total"], linhas)
    for indice, linha in enumerate(aba.iter_rows(min_row=2)):
        if indice in totais:
            for celula in linha:
                celula.font = Font(bold=True)
        elif indice < len(linhas) - 1:
            linha[0].alignment = Alignment(indent=1)  # categoria, debaixo do seu total
    for celula in aba[aba.max_row][1:]:
        celula.number_format = "0.0%"
    aba.column_dimensions["A"].width = 28
    for coluna in range(2, aba.max_column + 1):
        aba.column_dimensions[get_column_letter(coluna)].width = 12
    return enviar_planilha(planilha, f"imoney-dre-{dre.ano}.xlsx")


def decodificar(conteudo: bytes) -> str:
    try:
        return conteudo.decode("utf-8-sig")
    except UnicodeDecodeError:
        return conteudo.decode("cp1252")  # o "CSV" que o Excel em português salva


def ler_arquivo(nome: str, conteudo: bytes) -> list[tuple[int, tuple]]:
    """Linhas preenchidas com o número delas no arquivo (cabeçalho incluído, no máximo MAX_LINHAS + 2)."""
    nome = nome.lower()
    if not nome.endswith((".csv", ".xlsx")):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Envie um arquivo .xlsx (Excel) ou .csv.")
    try:
        if nome.endswith(".csv"):
            texto_csv = decodificar(conteudo)
            dialeto = csv.Sniffer().sniff(texto_csv[:4096], delimiters=";,\t")
            return preenchidas(csv.reader(io.StringIO(texto_csv), dialeto))
        with zipfile.ZipFile(io.BytesIO(conteudo)) as pacote:
            if sum(item.file_size for item in pacote.infolist()) > MAX_DESCOMPACTADO:
                raise ValueError("descompactado grande demais")
        planilha = load_workbook(io.BytesIO(conteudo), read_only=True, data_only=True)
        aba = planilha["Transações"] if "Transações" in planilha.sheetnames else planilha.worksheets[0]
        linhas = preenchidas(aba.iter_rows(values_only=True))
        planilha.close()
        return linhas
    except Exception as erro:  # arquivo de fora: qualquer defeito vira mensagem, nunca erro 500
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Não consegui ler o arquivo. Salve de novo como .xlsx ou .csv e tente outra vez.",
        ) from erro


def preenchidas(linhas) -> list[tuple[int, tuple]]:
    numeradas = ((numero, tuple(linha)) for numero, linha in enumerate(linhas, start=1) if any(map(texto, linha)))
    return list(islice(numeradas, MAX_LINHAS + 2))


def ler_data(valor) -> date:
    if isinstance(valor, datetime):
        return valor.date()
    if isinstance(valor, date):
        return valor
    escrito = texto(valor)
    for formato in ("%d/%m/%Y", "%Y-%m-%d", "%d/%m/%y"):
        try:
            return datetime.strptime(escrito, formato).date()
        except ValueError:
            continue
    raise ValueError(f'Data "{escrito}" inválida. Use dia/mês/ano, como 05/12/2026' if escrito else "Falta a data")


def ler_valor(valor) -> Decimal:
    if isinstance(valor, (int, float, Decimal)) and not isinstance(valor, bool):
        return Decimal(str(valor))
    numero = texto(valor).replace("R$", "").replace(" ", "")
    if not numero:
        raise ValueError("Falta o valor")
    if "," in numero:  # jeito brasileiro: 1.234,56
        numero = numero.replace(".", "").replace(",", ".")
    try:
        return Decimal(numero)
    except InvalidOperation:
        raise ValueError(f'Valor "{texto(valor)}" não é um número. Use só o número, como 89,90') from None


def mostrar(valor) -> str:
    if isinstance(valor, (date, datetime)):
        return ler_data(valor).strftime("%d/%m/%Y")
    if isinstance(valor, (float, Decimal)):
        return f"{valor:.2f}".replace(".", ",")
    return texto(valor)


def montar_transacao(sessao: Sessao, espaco: Espaco, celulas: tuple, categorias: dict, origens: dict) -> Transacao:
    """Transforma uma linha em transação (ainda fora do banco), com as mesmas regras do cadastro manual."""
    data, descricao, valor, tipo, categoria, origem, pago, contraparte = (list(celulas) + [None] * 8)[:8]
    pago = PAGO.get(texto(pago).lower())
    if pago is None:
        raise ValueError('Pago precisa ser "sim" ou "não"')
    if texto(tipo).lower() not in ("receita", "despesa"):
        raise ValueError('O tipo precisa ser "receita" ou "despesa"')
    tipo = TipoTransacao(texto(tipo).lower())

    opcoes = categorias.get(texto(categoria).lower())
    if not opcoes:
        raise ValueError(f'A categoria "{texto(categoria)}" não existe. Crie antes ou escolha uma da lista.')
    escolhida = next((c for c in opcoes if c.tipo == tipo), opcoes[0])

    conta_id = cartao_id = None
    if texto(origem):
        onde = origens.get(texto(origem).lower())
        if onde is None:
            raise ValueError(f'Não achei a conta ou o cartão "{texto(origem)}"')
        conta_id, cartao_id = onde

    try:
        dados = TransacaoCriar(
            descricao=texto(descricao),
            valor=ler_valor(valor),
            tipo=tipo,
            data=ler_data(data),
            categoria_id=escolhida.id,
            pago=pago,
            contraparte=texto(contraparte),
        )
        validar_categoria(sessao, espaco, escolhida.id, tipo)
        conta_id, cartao_id = resolver_origem(sessao, espaco, tipo, conta_id, cartao_id)
    except HTTPException as erro:
        raise ValueError(erro.detail) from None
    except ValidationError as erro:
        campo = erro.errors()[0]["loc"][0]
        raise ValueError(
            {
                "valor": "O valor precisa ser maior que zero, com no máximo 2 casas decimais",
                "descricao": "A descrição precisa ter de 1 a 120 letras",
                "contraparte": "O cliente ou fornecedor pode ter até 120 letras",
            }.get(campo, "Confira esta linha")
        ) from None
    campos = dados.model_dump(exclude={"conta_id", "cartao_id"})
    transacao = Transacao(**campos, conta_id=conta_id, cartao_id=cartao_id, espaco_id=espaco.id)
    try:
        conferir_pendente(transacao)  # a mesma regra do cadastro: compra no cartão não fica pendente
    except HTTPException as erro:
        raise ValueError(erro.detail) from None
    return transacao


def chave(transacao: Transacao) -> tuple:
    """O que faz duas transações serem "a mesma" na hora de importar de novo."""
    return (
        transacao.data,
        transacao.descricao.strip().lower(),
        transacao.valor,
        transacao.tipo,
        transacao.categoria_id,
        transacao.conta_id,
        transacao.cartao_id,
    )


@router.post("/importar", response_model=ResultadoImportacao)
def importar(arquivo: UploadFile, sessao: Sessao, espaco: EspacoAtual, usuario: UsuarioAtual, confirmar: bool = False):
    """Lê uma planilha .xlsx ou .csv no layout do modelo. Sem `confirmar`, só devolve a prévia com o erro
    de cada linha. Com `confirmar=true`, importa tudo de uma vez; se alguma linha tiver erro, não importa nada.
    Linhas iguais a transações que já estão no IMoney são puladas, então importar duas vezes não duplica."""
    # shortcut: o arquivo inteiro já chegou ao servidor aqui; publicado, limitar o corpo também no proxy (nginx)
    conteudo = arquivo.file.read(MAX_BYTES + 1)
    if len(conteudo) > MAX_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "A planilha passa de 2 MB. Divida em arquivos menores.")

    linhas = ler_arquivo(arquivo.filename or "", conteudo)
    if not linhas or [texto(v).lower() for v in linhas[0][1][:6]] != [c.lower() for c in COLUNAS]:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "A primeira linha precisa ser o cabeçalho do modelo: " + ", ".join(COLUNAS) + ". Baixe o modelo para ver.",
        )
    dados = linhas[1:]
    if not dados:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "A planilha não tem nenhuma transação preenchida.")
    if len(dados) > MAX_LINHAS:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, f"A planilha passa de {MAX_LINHAS} linhas. Divida em arquivos menores."
        )

    # Só as categorias, contas e cartões do próprio espaço entram na busca pelo nome
    categorias: dict[str, list[Categoria]] = {}
    for categoria in do_espaco(sessao, espaco, Categoria):
        categorias.setdefault(categoria.nome.lower(), []).append(categoria)
    origens = {conta.nome.lower(): (conta.id, None) for conta in do_espaco(sessao, espaco, Conta)}
    for cartao in do_espaco(sessao, espaco, Cartao):
        origens[(cartao.nome + SUFIXO_CARTAO).lower()] = (None, cartao.id)
        origens.setdefault(cartao.nome.lower(), (None, cartao.id))

    resultado: list[LinhaPlanilha] = []
    validas: list[tuple[LinhaPlanilha, Transacao]] = []
    for numero, celulas in dados:
        linha = LinhaPlanilha(linha=numero, celulas=[mostrar(v) for v in (list(celulas) + [None] * 8)[:8]])
        try:
            validas.append((linha, montar_transacao(sessao, espaco, celulas, categorias, origens)))
        except ValueError as erro:
            linha.erro = str(erro)
        resultado.append(linha)

    if validas:
        datas = [transacao.data for _, transacao in validas]
        ja_existem = {
            chave(t)
            for t in sessao.scalars(
                select(Transacao).where(Transacao.espaco_id == espaco.id, Transacao.data.between(min(datas), max(datas)))
            )
        }
        for linha, transacao in validas:
            linha.repetida = chave(transacao) in ja_existem
    novas = [transacao for linha, transacao in validas if not linha.repetida]
    com_erro = sum(linha.erro is not None for linha in resultado)

    importadas = 0
    if confirmar:
        if com_erro:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Corrija as linhas com erro antes de importar.")
        for transacao in novas:
            transacao.criado_por_id = usuario.id
        sessao.add_all(novas)
        sessao.commit()
        importadas = len(novas)
    return ResultadoImportacao(
        linhas=resultado, novas=len(novas), repetidas=len(validas) - len(novas), com_erro=com_erro, importadas=importadas
    )
