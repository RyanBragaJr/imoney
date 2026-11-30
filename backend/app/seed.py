"""Categorias que todo banco novo já ganha, para a pessoa não começar do zero."""

from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

from app.database import Base
from app.models import Categoria, TipoTransacao

RECEITA, DESPESA = TipoTransacao.RECEITA, TipoTransacao.DESPESA

CATEGORIAS_PADRAO = [
    ("Salário", RECEITA, "#2a9d8f"),
    ("Freelance", RECEITA, "#52d6b4"),
    ("Investimentos", RECEITA, "#a8dadc"),
    ("Alimentação", DESPESA, "#e07a7a"),
    ("Moradia", DESPESA, "#f4a261"),
    ("Transporte", DESPESA, "#e9c46a"),
    ("Saúde", DESPESA, "#ef476f"),
    ("Educação", DESPESA, "#118ab2"),
    ("Lazer", DESPESA, "#a78bfa"),
    ("Outros", DESPESA, "#8d99ae"),
]


def inicializar_banco(engine: Engine) -> None:
    """Cria as tabelas (se não existirem) e as categorias padrão (se o banco estiver vazio)."""
    Base.metadata.create_all(engine)
    with Session(engine) as sessao:
        if sessao.scalar(select(func.count()).select_from(Categoria)) == 0:
            sessao.add_all(Categoria(nome=nome, tipo=tipo, cor=cor) for nome, tipo, cor in CATEGORIAS_PADRAO)
            sessao.commit()
