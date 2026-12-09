import time
from collections import defaultdict
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select

from app.config import config
from app.dependencias import Sessao, UsuarioAtual
from app.models import TipoEspaco, Usuario
from app.schemas import Token, UsuarioCadastro, UsuarioSaida
from app.seed import criar_conta_padrao, criar_espaco
from app.seguranca import criar_token, gerar_hash, senha_confere

router = APIRouter(prefix="/auth", tags=["Login"])

# Limite de tentativas: 5 senhas erradas em 15 minutos bloqueiam aquele e-mail naquele endereço
# até a mais antiga sair da janela. Chave = IP + e-mail, para um atacante não trancar você para fora.
# shortcut: fica na memória do processo; com vários processos ou servidores, trocar por Redis
MAX_FALHAS = 5
JANELA_SEGUNDOS = 15 * 60
falhas_de_login: defaultdict[str, list[float]] = defaultdict(list)


def falhas_recentes(chave: str) -> list[float]:
    agora = time.monotonic()
    falhas_de_login[chave] = [t for t in falhas_de_login[chave] if agora - t < JANELA_SEGUNDOS]
    return falhas_de_login[chave]


def barrar_excesso(chave: str) -> list[float]:
    """As falhas recentes da chave, para quem chama anotar a próxima. Na quinta, responde 429 até a mais antiga sair."""
    falhas = falhas_recentes(chave)
    if len(falhas) >= MAX_FALHAS:
        espera = int(JANELA_SEGUNDOS - (time.monotonic() - falhas[0])) + 1
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            f"Muitas tentativas erradas. Tente de novo em {(espera + 59) // 60} minutos.",
            headers={"Retry-After": str(espera)},
        )
    return falhas


def ip_de(request: Request) -> str:
    return request.client.host if request.client else "?"


def token_para(usuario: Usuario) -> Token:
    return Token(access_token=criar_token(usuario.id), usuario=UsuarioSaida.model_validate(usuario))


@router.post("/cadastro", response_model=Token, status_code=status.HTTP_201_CREATED)
def cadastrar(dados: UsuarioCadastro, sessao: Sessao, request: Request):
    """Cria a conta e já devolve o token, para a pessoa entrar direto."""
    if not config.cadastro_aberto:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "O cadastro de novas contas está fechado")
    email = dados.email.lower()
    # Avisar que o e-mail já tem conta revela quem usa o IMoney: o limite impede testar uma lista de e-mails
    falhas = barrar_excesso(f"cadastro|{ip_de(request)}")
    if sessao.scalar(select(Usuario).where(Usuario.email == email)) is not None:
        falhas.append(time.monotonic())
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma conta com este e-mail")

    usuario = Usuario(nome=dados.nome, email=email, senha_hash=gerar_hash(dados.senha))
    sessao.add(usuario)
    criar_conta_padrao(sessao, criar_espaco(sessao, usuario, "Pessoal", TipoEspaco.PESSOAL))
    sessao.commit()
    return token_para(usuario)


@router.post("/login", response_model=Token)
def entrar(formulario: Annotated[OAuth2PasswordRequestForm, Depends()], sessao: Sessao, request: Request):
    """Recebe e-mail (no campo "username", padrão do OAuth2) e senha."""
    email = formulario.username.strip().lower()
    chave = f"{ip_de(request)}|{email}"
    falhas = barrar_excesso(chave)

    usuario = sessao.scalar(select(Usuario).where(Usuario.email == email))
    # A mesma mensagem para e-mail inexistente e senha errada: não damos pistas a quem tenta adivinhar
    if not senha_confere(formulario.password, usuario.senha_hash if usuario else None):
        falhas.append(time.monotonic())
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "E-mail ou senha incorretos",
            headers={"WWW-Authenticate": "Bearer"},
        )
    falhas_de_login.pop(chave, None)
    return token_para(usuario)


@router.get("/eu", response_model=UsuarioSaida)
def quem_sou_eu(usuario: UsuarioAtual):
    return usuario
