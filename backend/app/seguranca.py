"""Senhas e tokens de login."""

from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash

from app.config import config

ALGORITMO = "HS256"

# Argon2: o algoritmo de hash de senha recomendado hoje. Ele é lento de propósito,
# o que torna inviável alguém testar milhões de senhas se o banco vazar.
_hasher = PasswordHash.recommended()

# Usado quando o e-mail não existe, para o login demorar o mesmo tempo nos dois casos
# (assim ninguém descobre quais e-mails estão cadastrados medindo o tempo de resposta)
_HASH_FALSO = _hasher.hash("senha-que-nao-existe")


def gerar_hash(senha: str) -> str:
    return _hasher.hash(senha)


def senha_confere(senha: str, senha_hash: str | None) -> bool:
    if senha_hash is None:
        _hasher.verify(senha, _HASH_FALSO)
        return False
    return _hasher.verify(senha, senha_hash)


def criar_token(usuario_id: int) -> str:
    """Token JWT: um "crachá" assinado que diz quem é a pessoa e até quando vale."""
    agora = datetime.now(UTC)
    conteudo = {"sub": str(usuario_id), "iat": agora, "exp": agora + timedelta(minutes=config.jwt_minutos)}
    return jwt.encode(conteudo, config.jwt_segredo, algorithm=ALGORITMO)


def ler_token(token: str) -> int | None:
    """Devolve o id do usuário, ou None se o token for inválido, adulterado ou estiver vencido."""
    try:
        conteudo = jwt.decode(token, config.jwt_segredo, algorithms=[ALGORITMO])
        return int(conteudo["sub"])
    except (jwt.InvalidTokenError, KeyError, ValueError):
        return None
