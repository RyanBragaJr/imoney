import enum
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Date, DateTime, Enum, ForeignKey, Numeric, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class TipoTransacao(str, enum.Enum):
    RECEITA = "receita"
    DESPESA = "despesa"


# Guardado como texto ("receita"/"despesa"), o que funciona igual no SQLite e no MySQL
TipoColuna = Enum(
    TipoTransacao,
    native_enum=False,
    length=10,
    values_callable=lambda tipos: [t.value for t in tipos],
)


class Usuario(Base):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(80))
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    # Nunca guardamos a senha em si, só o "hash" (uma impressão digital irreversível dela)
    senha_hash: Mapped[str] = mapped_column(String(255))
    criado_em: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    # Apagar o usuário apaga junto as categorias e transações dele
    categorias: Mapped[list["Categoria"]] = relationship(back_populates="usuario", cascade="all, delete-orphan")
    transacoes: Mapped[list["Transacao"]] = relationship(back_populates="usuario", cascade="all, delete-orphan")


class Categoria(Base):
    __tablename__ = "categorias"
    # O mesmo nome pode existir para pessoas diferentes, mas não duas vezes para a mesma pessoa
    __table_args__ = (UniqueConstraint("usuario_id", "nome", "tipo", name="uq_categoria_usuario_nome_tipo"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    nome: Mapped[str] = mapped_column(String(50))
    tipo: Mapped[TipoTransacao] = mapped_column(TipoColuna)
    cor: Mapped[str] = mapped_column(String(7), default="#2a9d8f")

    usuario: Mapped[Usuario] = relationship(back_populates="categorias")
    transacoes: Mapped[list["Transacao"]] = relationship(back_populates="categoria")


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

    usuario: Mapped[Usuario] = relationship(back_populates="transacoes")
    categoria: Mapped[Categoria] = relationship(back_populates="transacoes", lazy="joined")
