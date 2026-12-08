"""Criação das tabelas e do que todo espaço novo já ganha (categorias e uma conta)."""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, inspect
from sqlalchemy.orm import Session

from app.models import Categoria, Conta, Espaco, Membro, Papel, TipoConta, TipoEspaco, TipoTransacao, Usuario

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

CATEGORIAS_EMPRESA = [
    ("Vendas", RECEITA, "#0ca30c", "grafico"),
    ("Serviços", RECEITA, "#199e70", "ferramenta"),
    ("Fornecedores", DESPESA, "#d95926", "carrinho"),
    ("Folha de pagamento", DESPESA, "#3987e5", "maleta"),
    ("Impostos", DESPESA, "#c98500", "fatura"),
    ("Aluguel", DESPESA, "#e66767", "casa"),
    ("Marketing", DESPESA, "#d55181", "celular"),
    ("Outros", DESPESA, "#8a8a8a", "etiqueta"),
]


def config_alembic() -> Config:
    alembic = Config()
    alembic.set_main_option("script_location", str(Path(__file__).parent.parent / "migracoes"))
    return alembic


def inicializar_banco(engine: Engine) -> None:
    """Aplica as migrações que faltam (em migracoes/versions), sem perder o que já está no banco."""
    alembic = config_alembic()
    with engine.connect() as conexao:  # cada migração confirma sozinha (migracoes/env.py)
        alembic.attributes["connection"] = conexao
        tabelas = inspect(conexao).get_table_names()
        # Banco criado antes do Alembic: já tem o esquema da 0001, então só marca e segue dali
        if "usuarios" in tabelas and "alembic_version" not in tabelas:
            command.stamp(alembic, "0001")
        command.upgrade(alembic, "head")


def criar_espaco(sessao: Session, dono: Usuario, nome: str, tipo: TipoEspaco) -> Espaco:
    """Cria o espaço com o dono e as categorias iniciais, para ninguém começar do zero."""
    espaco = Espaco(nome=nome, tipo=tipo)
    sessao.add_all([espaco, Membro(espaco=espaco, usuario=dono, papel=Papel.DONO)])
    padrao = CATEGORIAS_PADRAO if tipo == TipoEspaco.PESSOAL else CATEGORIAS_EMPRESA
    sessao.add_all(
        Categoria(espaco=espaco, nome=rotulo, tipo=natureza, cor=cor, icone=icone)
        for rotulo, natureza, cor, icone in padrao
    )
    return espaco


def criar_conta_padrao(sessao: Session, espaco: Espaco) -> None:
    """Uma conta para as primeiras transações; bancos e cartões a pessoa adiciona depois."""
    nome = "Carteira" if espaco.tipo == TipoEspaco.PESSOAL else "Caixa"
    sessao.add(Conta(espaco=espaco, nome=nome, tipo=TipoConta.CARTEIRA, cor="#8a8a8a"))
