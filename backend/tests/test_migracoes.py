"""As migrações criam o mesmo esquema dos modelos e não apagam o que já estava no banco."""

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import text

from app.database import Base, criar_engine
from app.seed import config_alembic, inicializar_banco


def test_migracoes_batem_com_os_modelos(tmp_path):
    engine = criar_engine(f"sqlite:///{tmp_path / 'novo.db'}")
    inicializar_banco(engine)
    with engine.connect() as conexao:
        diferencas = compare_metadata(MigrationContext.configure(conexao), Base.metadata)
        chaves_estrangeiras = conexao.exec_driver_sql("PRAGMA foreign_keys").scalar()
    engine.dispose()

    # Falhou aqui? Algum modelo mudou sem migração: rode "uv run alembic revision --autogenerate -m ..."
    assert diferencas == []
    assert chaves_estrangeiras == 1  # religadas depois de migrar


def test_banco_antigo_passa_para_espacos_sem_perder_dados(tmp_path):
    engine = criar_engine(f"sqlite:///{tmp_path / 'antigo.db'}")
    alembic = config_alembic()
    with engine.connect() as conexao:
        alembic.attributes["connection"] = conexao
        command.upgrade(alembic, "0001")  # o esquema de antes dos espaços
    with engine.begin() as conexao:
        conexao.execute(text("DROP TABLE alembic_version"))  # e de antes do Alembic, como os primeiros bancos
        conexao.execute(text("INSERT INTO usuarios (nome, email, senha_hash) VALUES ('Ana', 'a@x.com', 'x')"))
        conexao.execute(text("INSERT INTO usuarios (nome, email, senha_hash) VALUES ('Bruno', 'b@x.com', 'x')"))
        conexao.execute(text(
            "INSERT INTO categorias (usuario_id, nome, tipo, cor, icone) VALUES "
            "(1, 'Mercado', 'despesa', '#000000', 'talher'), (2, 'Mercado', 'despesa', '#000000', 'talher')"
        ))
        conexao.execute(text(
            "INSERT INTO contas (usuario_id, nome, tipo, saldo_inicial, cor) VALUES (2, 'Banco', 'corrente', 0, '#000000')"
        ))
        conexao.execute(text(
            "INSERT INTO transacoes (usuario_id, descricao, valor, tipo, data, categoria_id, conta_id) "
            "VALUES (2, 'Feira', 50, 'despesa', '2026-11-10', 2, 1)"
        ))

    inicializar_banco(engine)
    with engine.begin() as conexao:
        versao = conexao.execute(text("SELECT version_num FROM alembic_version")).scalar()
        espacos = conexao.execute(text("SELECT id, nome, tipo FROM espacos ORDER BY id")).all()
        membros = conexao.execute(text("SELECT espaco_id, usuario_id, papel FROM membros ORDER BY id")).all()
        transacao = conexao.execute(text("SELECT espaco_id, categoria_id, conta_id FROM transacoes")).one()
        categorias = conexao.execute(text("SELECT espaco_id FROM categorias ORDER BY id")).scalars().all()
        quebradas = conexao.exec_driver_sql("PRAGMA foreign_key_check").all()
        # Os ids dos espaços novos continuam depois dos que vieram dos usuários
        novo = conexao.execute(text("INSERT INTO espacos (nome, tipo) VALUES ('Loja', 'empresa')")).lastrowid
    engine.dispose()

    assert versao == ScriptDirectory.from_config(config_alembic()).get_current_head()
    assert espacos == [(1, "Pessoal", "pessoal"), (2, "Pessoal", "pessoal")]
    assert membros == [(1, 1, "dono"), (2, 2, "dono")]
    assert transacao == (2, 2, 1)  # a feira do Bruno ficou no espaço do Bruno
    assert categorias == [1, 2]
    assert quebradas == []
    assert novo == 3
