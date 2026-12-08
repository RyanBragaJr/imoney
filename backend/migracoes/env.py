"""Roda as migrações no banco do app (o mesmo de IMONEY_DATABASE_URL)."""

from alembic import context

import app.models  # noqa: F401  registra as tabelas no Base
from app.database import Base, engine


def migrar(conexao) -> None:
    sqlite = conexao.dialect.name == "sqlite"
    # No SQLite, alterar uma tabela é recriá-la e apagar a antiga. Com as chaves estrangeiras
    # ligadas, apagar "usuarios" apagaria em cascata tudo o que é de cada usuário.
    # O PRAGMA só vale fora de transação, por isso os commits em volta dele.
    conexao.commit()
    if sqlite:
        conexao.exec_driver_sql("PRAGMA foreign_keys=OFF")
    context.configure(connection=conexao, target_metadata=Base.metadata, render_as_batch=sqlite)
    with context.begin_transaction():
        context.run_migrations()
    conexao.commit()
    if sqlite:
        conexao.exec_driver_sql("PRAGMA foreign_keys=ON")
        conexao.commit()


# O app passa a própria conexão (seed.inicializar_banco); o comando "alembic" abre uma
conexao = context.config.attributes.get("connection")
if conexao is None:
    with engine.connect() as conexao:
        migrar(conexao)
else:
    migrar(conexao)
