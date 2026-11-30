from collections.abc import Iterator

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import config


def criar_engine(url: str) -> Engine:
    """Cria a conexão com o banco. O mesmo código serve para SQLite e MySQL."""
    if not url.startswith("sqlite"):
        return create_engine(url, pool_pre_ping=True)

    opcoes = {"connect_args": {"check_same_thread": False}}
    # Banco SQLite em memória (usado nos testes): uma única conexão compartilhada,
    # senão cada conexão enxergaria um banco vazio diferente
    if url in ("sqlite://", "sqlite:///:memory:"):
        opcoes["poolclass"] = StaticPool
    engine = create_engine(url, **opcoes)

    # O SQLite só respeita chaves estrangeiras se isso for ligado em cada conexão
    @event.listens_for(engine, "connect")
    def ligar_chaves_estrangeiras(conexao, _registro):
        cursor = conexao.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    return engine


engine = criar_engine(config.database_url)
SessaoLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def obter_sessao() -> Iterator[Session]:
    """Dependência do FastAPI: abre uma sessão por requisição e fecha no final."""
    with SessaoLocal() as sessao:
        yield sessao
