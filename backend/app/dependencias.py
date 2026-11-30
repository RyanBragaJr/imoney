from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from app.database import obter_sessao

# Atalho usado nas rotas: "sessao: Sessao" recebe uma sessão do banco pronta
Sessao = Annotated[Session, Depends(obter_sessao)]
