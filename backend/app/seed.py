"""Criação das tabelas e do que toda conta nova já ganha (categorias e uma carteira)."""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, inspect
from sqlalchemy.orm import Session

from app.models import Categoria, Conta, TipoConta, TipoTransacao, Usuario

RECEITA, DESPESA = TipoTransacao.RECEITA, TipoTransacao.DESPESA

# As cores das despesas seguem uma paleta conferida para daltonismo no fundo escuro,
# então duas categorias vizinhas num gráfico continuam distinguíveis.
CATEGORIAS_PADRAO = [
    ("Salário", RECEITA, "#0ca30c", "maleta"),
    ("Freelance", RECEITA, "#199e70", "notebook"),
    ("Investimentos", RECEITA, "#3987e5", "grafico"),
    ("Alimentação", DESPESA, "#d95926", "talher"),
    ("Moradia", DESPESA, "#3987e5", "casa"),
    ("Transporte", DESPESA, "#c98500", "carro"),
    ("Saúde", DESPESA, "#e66767", "saude"),
    ("Educação", DESPESA, "#9085e9", "livro"),
    ("Lazer", DESPESA, "#d55181", "jogo"),
    ("Outros", DESPESA, "#8a8a8a", "etiqueta"),
]


def inicializar_banco(engine: Engine) -> None:
    """Aplica as migrações que faltam (em migracoes/versions), sem perder o que já está no banco."""
    alembic = Config()
    alembic.set_main_option("script_location", str(Path(__file__).parent.parent / "migracoes"))
    with engine.connect() as conexao:  # cada migração confirma sozinha (migracoes/env.py)
        alembic.attributes["connection"] = conexao
        tabelas = inspect(conexao).get_table_names()
        # Banco criado antes do Alembic: já tem o esquema da 0001, então só marca e segue dali
        if "usuarios" in tabelas and "alembic_version" not in tabelas:
            command.stamp(alembic, "0001")
        command.upgrade(alembic, "head")


def criar_categorias_padrao(sessao: Session, usuario: Usuario) -> None:
    """Toda conta nova começa com estas categorias, para a pessoa não começar do zero."""
    sessao.add_all(
        Categoria(usuario=usuario, nome=nome, tipo=tipo, cor=cor, icone=icone)
        for nome, tipo, cor, icone in CATEGORIAS_PADRAO
    )


def criar_conta_padrao(sessao: Session, usuario: Usuario) -> None:
    """Uma carteira para as primeiras transações; bancos e cartões a pessoa adiciona depois."""
    sessao.add(Conta(usuario=usuario, nome="Carteira", tipo=TipoConta.CARTEIRA, cor="#8a8a8a"))
