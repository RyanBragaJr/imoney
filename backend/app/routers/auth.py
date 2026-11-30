from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select

from app.dependencias import Sessao, UsuarioAtual
from app.models import Usuario
from app.schemas import Token, UsuarioCadastro, UsuarioSaida
from app.seed import criar_categorias_padrao, criar_conta_padrao
from app.seguranca import criar_token, gerar_hash, senha_confere

router = APIRouter(prefix="/auth", tags=["Login"])


def token_para(usuario: Usuario) -> Token:
    return Token(access_token=criar_token(usuario.id), usuario=UsuarioSaida.model_validate(usuario))


@router.post("/cadastro", response_model=Token, status_code=status.HTTP_201_CREATED)
def cadastrar(dados: UsuarioCadastro, sessao: Sessao):
    """Cria a conta e já devolve o token, para a pessoa entrar direto."""
    email = dados.email.lower()
    if sessao.scalar(select(Usuario).where(Usuario.email == email)) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma conta com este e-mail")

    usuario = Usuario(nome=dados.nome, email=email, senha_hash=gerar_hash(dados.senha))
    sessao.add(usuario)
    criar_categorias_padrao(sessao, usuario)
    criar_conta_padrao(sessao, usuario)
    sessao.commit()
    return token_para(usuario)


@router.post("/login", response_model=Token)
def entrar(formulario: Annotated[OAuth2PasswordRequestForm, Depends()], sessao: Sessao):
    """Recebe e-mail (no campo "username", padrão do OAuth2) e senha."""
    usuario = sessao.scalar(select(Usuario).where(Usuario.email == formulario.username.strip().lower()))
    # A mesma mensagem para e-mail inexistente e senha errada: não damos pistas a quem tenta adivinhar
    if not senha_confere(formulario.password, usuario.senha_hash if usuario else None):
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "E-mail ou senha incorretos",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return token_para(usuario)


@router.get("/eu", response_model=UsuarioSaida)
def quem_sou_eu(usuario: UsuarioAtual):
    return usuario
