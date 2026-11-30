import enum
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Date, DateTime, Enum, ForeignKey, Numeric, SmallInteger, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class TipoTransacao(str, enum.Enum):
    RECEITA = "receita"
    DESPESA = "despesa"


class TipoConta(str, enum.Enum):
    CORRENTE = "corrente"
    POUPANCA = "poupanca"
    CARTEIRA = "carteira"
    INVESTIMENTO = "investimento"


def coluna_de_texto(enumeracao: type[enum.Enum], tamanho: int) -> Enum:
    """Guarda o enum como texto ("receita", "corrente"...), o que funciona igual no SQLite e no MySQL."""
    return Enum(enumeracao, native_enum=False, length=tamanho, values_callable=lambda itens: [i.value for i in itens])


TipoColuna = coluna_de_texto(TipoTransacao, 10)
TipoContaColuna = coluna_de_texto(TipoConta, 15)


class Usuario(Base):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(80))
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    # Nunca guardamos a senha em si, só o "hash" (uma impressão digital irreversível dela)
    senha_hash: Mapped[str] = mapped_column(String(255))
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    # Apagar o usuário apaga junto tudo o que é dele
    categorias: Mapped[list["Categoria"]] = relationship(back_populates="usuario", cascade="all, delete-orphan")
    transacoes: Mapped[list["Transacao"]] = relationship(back_populates="usuario", cascade="all, delete-orphan")
    contas: Mapped[list["Conta"]] = relationship(back_populates="usuario", cascade="all, delete-orphan")
    cartoes: Mapped[list["Cartao"]] = relationship(back_populates="usuario", cascade="all, delete-orphan")
    metas: Mapped[list["Meta"]] = relationship(back_populates="usuario", cascade="all, delete-orphan")


class Categoria(Base):
    __tablename__ = "categorias"
    # O mesmo nome pode existir para pessoas diferentes, mas não duas vezes para a mesma pessoa
    __table_args__ = (UniqueConstraint("usuario_id", "nome", "tipo", name="uq_categoria_usuario_nome_tipo"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    nome: Mapped[str] = mapped_column(String(50))
    tipo: Mapped[TipoTransacao] = mapped_column(TipoColuna)
    cor: Mapped[str] = mapped_column(String(7), default="#8a8a8a")
    # Nome do ícone (o front-end transforma em desenho): "talher", "casa", "carro"...
    icone: Mapped[str] = mapped_column(String(30), default="etiqueta")

    usuario: Mapped[Usuario] = relationship(back_populates="categorias")
    transacoes: Mapped[list["Transacao"]] = relationship(back_populates="categoria")


class Conta(Base):
    """Conta de banco, poupança, carteira (dinheiro vivo) ou investimento."""

    __tablename__ = "contas"
    __table_args__ = (UniqueConstraint("usuario_id", "nome", name="uq_conta_usuario_nome"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    nome: Mapped[str] = mapped_column(String(50))
    tipo: Mapped[TipoConta] = mapped_column(TipoContaColuna)
    # Quanto já havia na conta antes de começar a usar o IMoney
    saldo_inicial: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"))
    cor: Mapped[str] = mapped_column(String(7), default="#1ed760")

    usuario: Mapped[Usuario] = relationship(back_populates="contas")
    transacoes: Mapped[list["Transacao"]] = relationship(back_populates="conta")


class Cartao(Base):
    """Cartão de crédito. As compras entram na fatura conforme o dia de fechamento."""

    __tablename__ = "cartoes"
    __table_args__ = (UniqueConstraint("usuario_id", "nome", name="uq_cartao_usuario_nome"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    nome: Mapped[str] = mapped_column(String(50))
    limite: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    # Dias de 1 a 28, para existirem em todos os meses (fevereiro incluído)
    dia_fechamento: Mapped[int] = mapped_column(SmallInteger)
    dia_vencimento: Mapped[int] = mapped_column(SmallInteger)
    cor: Mapped[str] = mapped_column(String(7), default="#9085e9")

    usuario: Mapped[Usuario] = relationship(back_populates="cartoes")
    transacoes: Mapped[list["Transacao"]] = relationship(back_populates="cartao")
    pagamentos: Mapped[list["PagamentoFatura"]] = relationship(back_populates="cartao", cascade="all, delete-orphan")


class PagamentoFatura(Base):
    """Pagamento de uma fatura: sai dinheiro da conta, mas não é despesa nova (as compras já foram contadas)."""

    __tablename__ = "pagamentos_fatura"

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    cartao_id: Mapped[int] = mapped_column(ForeignKey("cartoes.id", ondelete="CASCADE"), index=True)
    conta_id: Mapped[int] = mapped_column(ForeignKey("contas.id"), index=True)
    # Mês de vencimento da fatura paga, no formato AAAA-MM
    fatura: Mapped[str] = mapped_column(String(7), index=True)
    valor: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    data: Mapped[date] = mapped_column(Date)

    cartao: Mapped[Cartao] = relationship(back_populates="pagamentos")
    conta: Mapped[Conta] = relationship(lazy="joined")


class Meta(Base):
    """Limite de gasto por mês numa categoria de despesa (ex.: R$ 800 em Alimentação)."""

    __tablename__ = "metas"
    __table_args__ = (UniqueConstraint("usuario_id", "categoria_id", name="uq_meta_usuario_categoria"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    categoria_id: Mapped[int] = mapped_column(ForeignKey("categorias.id", ondelete="CASCADE"))
    limite_mensal: Mapped[Decimal] = mapped_column(Numeric(12, 2))

    usuario: Mapped[Usuario] = relationship(back_populates="metas")
    categoria: Mapped[Categoria] = relationship(lazy="joined")


class Transacao(Base):
    __tablename__ = "transacoes"

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    descricao: Mapped[str] = mapped_column(String(120))
    # Numeric (e não float) para dinheiro: os centavos ficam exatos
    valor: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    tipo: Mapped[TipoTransacao] = mapped_column(TipoColuna)
    data: Mapped[date] = mapped_column(Date, index=True)
    categoria_id: Mapped[int] = mapped_column(ForeignKey("categorias.id"), index=True)
    # Cada transação sai de uma conta OU de um cartão (nunca dos dois)
    conta_id: Mapped[int | None] = mapped_column(ForeignKey("contas.id"), index=True)
    cartao_id: Mapped[int | None] = mapped_column(ForeignKey("cartoes.id"), index=True)

    usuario: Mapped[Usuario] = relationship(back_populates="transacoes")
    categoria: Mapped[Categoria] = relationship(back_populates="transacoes", lazy="joined")
    conta: Mapped[Conta | None] = relationship(back_populates="transacoes", lazy="joined")
    cartao: Mapped[Cartao | None] = relationship(back_populates="transacoes", lazy="joined")
