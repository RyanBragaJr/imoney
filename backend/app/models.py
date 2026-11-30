import enum
from datetime import date
from decimal import Decimal

from sqlalchemy import Date, Enum, ForeignKey, Numeric, String, UniqueConstraint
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


class Categoria(Base):
    __tablename__ = "categorias"
    __table_args__ = (UniqueConstraint("nome", "tipo", name="uq_categoria_nome_tipo"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(50))
    tipo: Mapped[TipoTransacao] = mapped_column(TipoColuna)
    cor: Mapped[str] = mapped_column(String(7), default="#2a9d8f")

    transacoes: Mapped[list["Transacao"]] = relationship(back_populates="categoria")


class Transacao(Base):
    __tablename__ = "transacoes"

    id: Mapped[int] = mapped_column(primary_key=True)
    descricao: Mapped[str] = mapped_column(String(120))
    # Numeric (e não float) para dinheiro: 0.1 + 0.2 dá exatamente 0.30
    valor: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    tipo: Mapped[TipoTransacao] = mapped_column(TipoColuna)
    data: Mapped[date] = mapped_column(Date, index=True)
    categoria_id: Mapped[int] = mapped_column(ForeignKey("categorias.id"), index=True)

    categoria: Mapped[Categoria] = relationship(back_populates="transacoes", lazy="joined")
