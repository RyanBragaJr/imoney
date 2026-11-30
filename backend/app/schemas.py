"""Formatos de entrada e saída da API (validados pelo Pydantic)."""

from datetime import date
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, EmailStr, Field, PlainSerializer, StringConstraints

from app.models import TipoTransacao

# Valor em dinheiro: positivo e com no máximo 2 casas decimais.
# Na resposta em JSON vira número (1234.5) em vez de texto ("1234.50").
Dinheiro = Annotated[
    Decimal,
    Field(gt=0, max_digits=12, decimal_places=2, examples=[150.90]),
    PlainSerializer(float, return_type=float, when_used="json"),
]
# Valor de saída (pode ser negativo, como um saldo), também como número no JSON
ValorSaida = Annotated[Decimal, PlainSerializer(float, return_type=float, when_used="json")]
Cor = Annotated[str, Field(pattern=r"^#[0-9a-fA-F]{6}$", examples=["#2a9d8f"])]


class Entrada(BaseModel):
    # Tira espaços das pontas de todo texto recebido
    model_config = ConfigDict(str_strip_whitespace=True)


# ----------------------------------------------------------------- categorias
class CategoriaCriar(Entrada):
    nome: str = Field(min_length=1, max_length=50, examples=["Mercado"])
    tipo: TipoTransacao
    cor: Cor = "#2a9d8f"


class CategoriaAtualizar(Entrada):
    nome: str | None = Field(default=None, min_length=1, max_length=50)
    cor: Cor | None = None


class CategoriaSaida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    tipo: TipoTransacao
    cor: str


# ----------------------------------------------------------------- transações
class TransacaoCriar(Entrada):
    descricao: str = Field(min_length=1, max_length=120, examples=["Compra no mercado"])
    valor: Dinheiro
    tipo: TipoTransacao
    data: date
    categoria_id: int


class TransacaoAtualizar(Entrada):
    descricao: str | None = Field(default=None, min_length=1, max_length=120)
    valor: Dinheiro | None = None
    tipo: TipoTransacao | None = None
    data: date | None = None
    categoria_id: int | None = None


class TransacaoSaida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    descricao: str
    valor: ValorSaida
    tipo: TipoTransacao
    data: date
    categoria: CategoriaSaida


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


# ----------------------------------------------------------------- dashboard
class Resumo(BaseModel):
    mes: str
    receitas: ValorSaida
    despesas: ValorSaida
    saldo: ValorSaida
    quantidade_transacoes: int
    saldo_acumulado: ValorSaida  # tudo o que entrou menos tudo o que saiu, desde o começo


class TotalPorCategoria(BaseModel):
    categoria_id: int
    nome: str
    cor: str
    total: ValorSaida
    percentual: float


class TotalDoMes(BaseModel):
    mes: str
    receitas: ValorSaida
    despesas: ValorSaida
    saldo: ValorSaida
