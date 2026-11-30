"""Criação das tabelas e das categorias que toda conta nova já ganha."""

from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.database import Base
from app.models import Categoria, TipoTransacao, Usuario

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
    """Cria as tabelas que ainda não existem."""
    Base.metadata.create_all(engine)


def criar_categorias_padrao(sessao: Session, usuario: Usuario) -> None:
    """Toda conta nova começa com estas categorias, para a pessoa não começar do zero."""
    sessao.add_all(
        Categoria(usuario=usuario, nome=nome, tipo=tipo, cor=cor) for nome, tipo, cor in CATEGORIAS_PADRAO
    )
