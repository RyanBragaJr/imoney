from pydantic_settings import BaseSettings, SettingsConfigDict


class Configuracoes(BaseSettings):
    """Configurações lidas de variáveis de ambiente com o prefixo FINTRACK_ (ou de um arquivo .env).

    Exemplo para usar MySQL em vez de SQLite:
        FINTRACK_DATABASE_URL=mysql+pymysql://usuario:senha@localhost:3306/fintrack
    """

    model_config = SettingsConfigDict(env_file=".env", env_prefix="FINTRACK_")

    database_url: str = "sqlite:///./fintrack.db"
    cors_origens: list[str] = ["http://localhost:5173"]

    # Chave que assina os tokens de login. Em produção, defina FINTRACK_JWT_SEGREDO
    # com um texto longo e aleatório (ex.: python -c "import secrets; print(secrets.token_urlsafe(48))")
    jwt_segredo: str = "segredo-de-desenvolvimento-troque-em-producao"
    jwt_minutos: int = 60 * 24  # o login vale por 1 dia


config = Configuracoes()
