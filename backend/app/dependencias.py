from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.database import obter_sessao
from app.models import Usuario
from app.seguranca import ler_token

# Atalho usado nas rotas: "sessao: Sessao" recebe uma sessão do banco pronta
Sessao = Annotated[Session, Depends(obter_sessao)]

# Lê o cabeçalho "Authorization: Bearer <token>". O tokenUrl faz o botão
# "Authorize" da documentação (/docs) funcionar.
_esquema_token = OAuth2PasswordBearer(tokenUrl="/auth/login")


def obter_usuario_atual(token: Annotated[str, Depends(_esquema_token)], sessao: Sessao) -> Usuario:
    usuario_id = ler_token(token)
    usuario = sessao.get(Usuario, usuario_id) if usuario_id is not None else None
    if usuario is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Sessão inválida ou expirada. Entre de novo.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return usuario


# Atalho para rotas protegidas: "usuario: UsuarioAtual" exige login e entrega quem está logado
UsuarioAtual = Annotated[Usuario, Depends(obter_usuario_atual)]
