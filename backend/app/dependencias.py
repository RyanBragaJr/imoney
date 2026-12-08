from typing import Annotated

from fastapi import Depends, Header, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import obter_sessao
from app.models import Espaco, Membro, Papel, TipoEspaco, Usuario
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


def obter_espaco_atual(
    usuario: UsuarioAtual,
    sessao: Sessao,
    request: Request,
    x_espaco: Annotated[int | None, Header(description="Id do espaço; sem ele, vale o pessoal")] = None,
) -> Espaco:
    consulta = select(Membro).where(Membro.usuario_id == usuario.id)
    if x_espaco is None:
        consulta = consulta.join(Membro.espaco).where(Espaco.tipo == TipoEspaco.PESSOAL)
    else:
        consulta = consulta.where(Membro.espaco_id == x_espaco)
    # Espaço de outra pessoa responde igual a um que não existe: não confirmamos que ele existe
    membro = sessao.scalars(consulta.limit(1)).first()
    if membro is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Espaço não encontrado")
    if membro.papel == Papel.LEITOR and request.method not in ("GET", "HEAD"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Neste espaço você só pode ver os dados")
    return membro.espaco


# Atalho para rotas de dados: "espaco: EspacoAtual" exige login e entrega o espaço escolhido
EspacoAtual = Annotated[Espaco, Depends(obter_espaco_atual)]
