from pydantic_settings import BaseSettings, SettingsConfigDict


class Configuracoes(BaseSettings):
    """Configurações lidas de variáveis de ambiente com o prefixo FINTRACK_ (ou de um arquivo .env).

    Exemplo para usar MySQL em vez de SQLite:
        FINTRACK_DATABASE_URL=mysql+pymysql://usuario:senha@localhost:3306/fintrack
    """

    model_config = SettingsConfigDict(env_file=".env", env_prefix="FINTRACK_")

    database_url: str = "sqlite:///./fintrack.db"
    cors_origens: list[str] = ["http://localhost:5173"]


config = Configuracoes()
