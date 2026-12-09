"""Formatos de entrada e saída da API (validados pelo Pydantic)."""

from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, PlainSerializer, StringConstraints

from app.models import Papel, TipoConta, TipoEspaco, TipoTransacao

# Valor em dinheiro: positivo e com no máximo 2 casas decimais.
# Na resposta em JSON vira número (1234.5) em vez de texto ("1234.50").
Dinheiro = Annotated[
    Decimal,
    Field(gt=0, max_digits=12, decimal_places=2, examples=[150.90]),
    PlainSerializer(float, return_type=float, when_used="json"),
]
# Valor de saída (pode ser negativo, como um saldo), também como número no JSON
ValorSaida = Annotated[Decimal, PlainSerializer(float, return_type=float, when_used="json")]

# Campo de texto que pode ficar em branco: vazio vira None (e, na edição, apaga o que havia)
TextoOpcional = Annotated[str | None, Field(max_length=120), AfterValidator(lambda texto: texto or None)]
# Saldo inicial de uma conta: pode ser zero ou até negativo (cheque especial)
ValorLivre = Annotated[
    Decimal,
    Field(max_digits=12, decimal_places=2, examples=[1500.00]),
    PlainSerializer(float, return_type=float, when_used="json"),
]
Cor = Annotated[str, Field(pattern=r"^#[0-9a-fA-F]{6}$", examples=["#1ed760"])]
Icone = Annotated[str, Field(pattern=r"^[a-z0-9-]{1,30}$", examples=["talher"])]
# Dias de 1 a 28 existem em todos os meses, então a fatura nunca cai num dia inexistente
Dia = Annotated[int, Field(ge=1, le=28, examples=[3])]
Mes = Annotated[str, Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$", examples=["2026-11"])]


class Entrada(BaseModel):
    # Tira espaços das pontas de todo texto recebido
    model_config = ConfigDict(str_strip_whitespace=True)


# ----------------------------------------------------------------- categorias
class CategoriaCriar(Entrada):
    nome: str = Field(min_length=1, max_length=50, examples=["Mercado"])
    tipo: TipoTransacao
    cor: Cor = "#8a8a8a"
    icone: Icone = "etiqueta"


class CategoriaAtualizar(Entrada):
    nome: str | None = Field(default=None, min_length=1, max_length=50)
    cor: Cor | None = None
    icone: Icone | None = None


class CategoriaSaida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    tipo: TipoTransacao
    cor: str
    icone: str


# ----------------------------------------------------------------- contas
class ContaCriar(Entrada):
    nome: str = Field(min_length=1, max_length=50, examples=["Nubank"])
    tipo: TipoConta = TipoConta.CORRENTE
    saldo_inicial: ValorLivre = Decimal("0.00")
    cor: Cor = "#1ed760"


class ContaAtualizar(Entrada):
    nome: str | None = Field(default=None, min_length=1, max_length=50)
    tipo: TipoConta | None = None
    saldo_inicial: ValorLivre | None = None
    cor: Cor | None = None


class ContaResumo(BaseModel):
    """A conta dentro de uma transação: só o necessário para mostrar."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    tipo: TipoConta
    cor: str


class ContaSaida(ContaResumo):
    saldo_inicial: ValorSaida
    saldo_atual: ValorSaida  # até hoje
    saldo_previsto: ValorSaida  # contando também o que já foi lançado para os próximos dias


# ----------------------------------------------------------------- cartões
class CartaoCriar(Entrada):
    nome: str = Field(min_length=1, max_length=50, examples=["Cartão Nubank"])
    limite: Dinheiro
    dia_fechamento: Dia
    dia_vencimento: Dia
    cor: Cor = "#9085e9"


class CartaoAtualizar(Entrada):
    nome: str | None = Field(default=None, min_length=1, max_length=50)
    limite: Dinheiro | None = None
    dia_fechamento: Dia | None = None
    dia_vencimento: Dia | None = None
    cor: Cor | None = None


class CartaoResumo(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    cor: str


StatusFatura = Literal["aberta", "fechada", "vencida", "paga", "sem_gastos"]


class FaturaResumo(BaseModel):
    mes: str  # mês do vencimento, AAAA-MM
    inicio: date  # primeiro dia de compras que entram nela
    fechamento: date  # último dia de compras que entram nela
    vencimento: date
    total: ValorSaida
    pago: ValorSaida
    restante: ValorSaida
    status: StatusFatura


class FaturaDetalhe(FaturaResumo):
    transacoes: list["TransacaoSaida"]


class CartaoSaida(CartaoResumo):
    limite: ValorSaida
    dia_fechamento: int
    dia_vencimento: int
    fatura_atual: FaturaResumo  # a que está recebendo as compras de hoje
    fatura_fechada: FaturaResumo | None  # a anterior, se já fechou e ainda falta pagar
    limite_usado: ValorSaida  # tudo o que foi comprado e ainda não foi pago
    disponivel: ValorSaida


class PagamentoCriar(Entrada):
    conta_id: int
    # Sem valor, paga o que falta da fatura
    valor: Dinheiro | None = None
    data: date | None = None


# ----------------------------------------------------------------- metas
class MetaCriar(Entrada):
    categoria_id: int
    limite_mensal: Dinheiro


class MetaAtualizar(Entrada):
    limite_mensal: Dinheiro


class MetaSaida(BaseModel):
    id: int
    categoria: CategoriaSaida
    limite_mensal: ValorSaida
    gasto: ValorSaida
    restante: ValorSaida  # negativo quando passou do limite
    percentual: float


# ----------------------------------------------------------------- transações
class TransacaoCriar(Entrada):
    descricao: str = Field(min_length=1, max_length=120, examples=["Compra no mercado"])
    valor: Dinheiro
    tipo: TipoTransacao
    data: date
    categoria_id: int
    # De onde saiu (ou para onde foi) o dinheiro: uma conta OU um cartão.
    # Sem nenhum dos dois, usa a primeira conta do espaço.
    conta_id: int | None = None
    cartao_id: int | None = None
    # False: conta a pagar (ou a receber) que ainda não mexeu no saldo; a data vira o vencimento
    pago: bool = True
    contraparte: TextoOpcional = Field(default=None, examples=["Clínica Sorriso"])


class TransacaoAtualizar(Entrada):
    descricao: str | None = Field(default=None, min_length=1, max_length=120)
    valor: Dinheiro | None = None
    tipo: TipoTransacao | None = None
    data: date | None = None
    categoria_id: int | None = None
    conta_id: int | None = None
    cartao_id: int | None = None
    pago: bool | None = None
    contraparte: TextoOpcional = None


class QuemLancou(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str


class TransacaoSaida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    descricao: str
    valor: ValorSaida
    tipo: TipoTransacao
    data: date
    categoria: CategoriaSaida
    conta: ContaResumo | None
    cartao: CartaoResumo | None
    pago: bool
    contraparte: str | None
    criado_por: QuemLancou | None


# ----------------------------------------------------------------- usuários e login
class UsuarioCadastro(BaseModel):
    # Só o nome perde os espaços das pontas; na senha, espaço pode fazer parte dela
    nome: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)] = Field(examples=["Ryan"])
    email: EmailStr = Field(examples=["ryan@email.com"])
    senha: str = Field(min_length=8, max_length=128, examples=["uma-senha-forte"])


class UsuarioSaida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    email: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioSaida


# ----------------------------------------------------------------- espaços
class EspacoCriar(BaseModel):
    nome: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)] = Field(
        examples=["Minha Empresa Ltda"]
    )


class EspacoSaida(BaseModel):
    id: int
    nome: str
    tipo: TipoEspaco
    # O papel de quem pediu a lista: muda o que a tela deixa fazer
    papel: Papel


# Dono só existe um, o que criou o espaço; os outros entram como editor ou leitor
PapelDeMembro = Literal["editor", "leitor"]


class MembroAdicionar(BaseModel):
    email: EmailStr = Field(examples=["socia@email.com"])
    papel: PapelDeMembro = "editor"


class MembroAlterar(BaseModel):
    papel: PapelDeMembro


class MembroSaida(BaseModel):
    usuario_id: int
    nome: str
    email: str
    papel: Papel


# ----------------------------------------------------------------- dashboard
class TotaisPendentes(BaseModel):
    vencido: ValorSaida
    quantidade_vencida: int
    proximos_7_dias: ValorSaida  # de hoje até daqui a 7 dias
    total: ValorSaida


class LinhaDre(BaseModel):
    nome: str
    meses: list[ValorSaida]  # janeiro a dezembro
    total: ValorSaida


class Dre(BaseModel):
    """DRE simplificada do ano: receitas e despesas por categoria (a maior primeiro) e o resultado."""

    ano: int
    receita_bruta: LinhaDre
    receitas: list[LinhaDre]
    total_despesas: LinhaDre
    despesas: list[LinhaDre]
    resultado: LinhaDre


class ContasPendentes(BaseModel):
    a_pagar: TotaisPendentes
    a_receber: TotaisPendentes


class Resumo(BaseModel):
    mes: str
    receitas: ValorSaida
    despesas: ValorSaida
    saldo: ValorSaida
    quantidade_transacoes: int
    saldo_acumulado: ValorSaida  # soma do saldo de todas as contas (o "saldo geral")


class TotalPorCategoria(BaseModel):
    categoria_id: int
    nome: str
    cor: str
    icone: str
    total: ValorSaida
    percentual: float


class TotalDoMes(BaseModel):
    mes: str
    receitas: ValorSaida
    despesas: ValorSaida
    saldo: ValorSaida


# ----------------------------------------------------------------- planilha
class LinhaPlanilha(BaseModel):
    linha: int  # número da linha no Excel, para a pessoa achar onde corrigir
    celulas: list[str]  # o que estava escrito, já formatado para mostrar na prévia
    erro: str | None = None
    repetida: bool = False  # igual a uma transação que já está no IMoney: é pulada


class ResultadoImportacao(BaseModel):
    linhas: list[LinhaPlanilha]
    novas: int
    repetidas: int
    com_erro: int
    importadas: int


# FaturaDetalhe cita TransacaoSaida, que é definida depois dela
FaturaDetalhe.model_rebuild()
