import secrets

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


def criar_segredo() -> str:
    """Sem IMONEY_JWT_SEGREDO, cria uma chave aleatória e guarda no .env (que fica fora do git).

    Assim nunca existe uma chave conhecida escrita no código, e os logins continuam valendo
    quando a API reinicia.
    """
    segredo = secrets.token_urlsafe(48)
    with open(".env", "a", encoding="utf-8") as arquivo:
        arquivo.write(f"\nIMONEY_JWT_SEGREDO={segredo}\n")
    return segredo


class Configuracoes(BaseSettings):
    """Configurações lidas de variáveis de ambiente com o prefixo IMONEY_ (ou de um arquivo .env).

    Exemplo para usar MySQL em vez de SQLite:
        IMONEY_DATABASE_URL=mysql+pymysql://usuario:senha@localhost:3306/imoney
    """

    model_config = SettingsConfigDict(env_file=".env", env_prefix="IMONEY_")

    database_url: str = "sqlite:///./imoney.db"
    cors_origens: list[str] = ["http://localhost:5173"]

    # Chave que assina os tokens de login. Se não for definida, uma aleatória é criada no .env
    jwt_segredo: str = Field(default_factory=criar_segredo)
    jwt_minutos: int = 60 * 24  # o login vale por 1 dia

    # Hospedado só para você? IMONEY_CADASTRO_ABERTO=false impede que outras pessoas criem conta
    cadastro_aberto: bool = True


config = Configuracoes()
