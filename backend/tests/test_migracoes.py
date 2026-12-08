"""As migrações criam o mesmo esquema dos modelos e não apagam o que já estava no banco."""

from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import text

from app.database import Base, criar_engine
from app.seed import inicializar_banco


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


def test_banco_de_antes_das_migracoes_nao_perde_dados(tmp_path):
    engine = criar_engine(f"sqlite:///{tmp_path / 'antigo.db'}")
    Base.metadata.create_all(engine)  # era assim que o IMoney criava o banco antes do Alembic
    with engine.begin() as conexao:
        conexao.execute(text("INSERT INTO usuarios (nome, email, senha_hash) VALUES ('Ana', 'ana@email.com', 'x')"))

    inicializar_banco(engine)
    with engine.connect() as conexao:
        versao = conexao.execute(text("SELECT version_num FROM alembic_version")).scalar()
        usuarios = conexao.execute(text("SELECT count(*) FROM usuarios")).scalar()
    engine.dispose()

    assert versao is not None
    assert usuarios == 1
