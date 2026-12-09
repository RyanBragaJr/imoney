import time

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.dependencias import Sessao, UsuarioAtual
from app.models import Membro, Papel, TipoEspaco, Usuario
from app.routers.auth import barrar_excesso
from app.schemas import EspacoCriar, EspacoSaida, MembroAdicionar, MembroAlterar, MembroSaida
from app.seed import criar_conta_padrao, criar_espaco

router = APIRouter(prefix="/espacos", tags=["Espaços"])


def saida(membro: Membro) -> EspacoSaida:
    return EspacoSaida(id=membro.espaco.id, nome=membro.espaco.nome, tipo=membro.espaco.tipo, papel=membro.papel)


def saida_membro(membro: Membro) -> MembroSaida:
    pessoa = membro.usuario
    return MembroSaida(usuario_id=pessoa.id, nome=pessoa.nome, email=pessoa.email, papel=membro.papel)


def buscar_membro(sessao: Sessao, espaco_id: int, usuario_id: int) -> Membro | None:
    return sessao.scalar(select(Membro).where(Membro.espaco_id == espaco_id, Membro.usuario_id == usuario_id))


def minha_participacao(sessao: Sessao, espaco_id: int, usuario: UsuarioAtual) -> Membro:
    """Quem não é membro recebe 404, como se o espaço não existisse."""
    membro = buscar_membro(sessao, espaco_id, usuario.id)
    if membro is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Espaço não encontrado")
    return membro


def exigir_dono(membro: Membro, acao: str) -> None:
    if membro.papel != Papel.DONO:
        raise HTTPException(status.HTTP_403_FORBIDDEN, f"Só o dono pode {acao}")


@router.get("", response_model=list[EspacoSaida])
def listar(sessao: Sessao, usuario: UsuarioAtual):
    """Os espaços de que a pessoa participa; o pessoal vem primeiro (é o mais antigo)."""
    membros = sessao.scalars(select(Membro).where(Membro.usuario_id == usuario.id).order_by(Membro.espaco_id)).all()
    return [saida(m) for m in membros]


@router.post("", response_model=EspacoSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: EspacoCriar, sessao: Sessao, usuario: UsuarioAtual):
    """Cria o espaço de uma empresa, com quem criou como dono."""
    espaco = criar_espaco(sessao, usuario, dados.nome, TipoEspaco.EMPRESA)
    criar_conta_padrao(sessao, espaco)
    sessao.commit()
    return saida(espaco.membros[0])


@router.delete("/{espaco_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir(espaco_id: int, sessao: Sessao, usuario: UsuarioAtual):
    """Apaga o espaço e todos os dados dele. Só o dono pode, e o pessoal não sai."""
    eu = minha_participacao(sessao, espaco_id, usuario)
    exigir_dono(eu, "excluir o espaço")
    if eu.espaco.tipo == TipoEspaco.PESSOAL:
        raise HTTPException(status.HTTP_409_CONFLICT, "O espaço pessoal não pode ser excluído")
    sessao.delete(eu.espaco)
    sessao.commit()


# ----------------------------------------------------------------- membros
@router.get("/{espaco_id}/membros", response_model=list[MembroSaida])
def listar_membros(espaco_id: int, sessao: Sessao, usuario: UsuarioAtual):
    """Quem participa do espaço, na ordem em que entrou. Qualquer membro pode ver."""
    minha_participacao(sessao, espaco_id, usuario)
    membros = sessao.scalars(select(Membro).where(Membro.espaco_id == espaco_id).order_by(Membro.id))
    return [saida_membro(m) for m in membros]


@router.post("/{espaco_id}/membros", response_model=MembroSaida, status_code=status.HTTP_201_CREATED)
def adicionar_membro(espaco_id: int, dados: MembroAdicionar, sessao: Sessao, usuario: UsuarioAtual):
    """O dono põe no espaço alguém que já tem conta no IMoney, pelo e-mail."""
    eu = minha_participacao(sessao, espaco_id, usuario)
    exigir_dono(eu, "adicionar membros")
    if eu.espaco.tipo == TipoEspaco.PESSOAL:
        raise HTTPException(status.HTTP_409_CONFLICT, "O espaço pessoal é só seu. Para dividir, crie uma empresa")

    # O 404 revela quem não tem conta: o limite impede usar o convite para testar uma lista de e-mails
    falhas = barrar_excesso(f"convite|{usuario.id}")
    pessoa = sessao.scalar(select(Usuario).where(Usuario.email == dados.email.lower()))
    if pessoa is None:
        falhas.append(time.monotonic())
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Ninguém com esse e-mail tem conta no IMoney")
    if buscar_membro(sessao, espaco_id, pessoa.id) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Essa pessoa já participa deste espaço")

    membro = Membro(espaco_id=espaco_id, usuario=pessoa, papel=Papel(dados.papel))
    sessao.add(membro)
    sessao.commit()
    return saida_membro(membro)


@router.patch("/{espaco_id}/membros/{usuario_id}", response_model=MembroSaida)
def alterar_membro(espaco_id: int, usuario_id: int, dados: MembroAlterar, sessao: Sessao, usuario: UsuarioAtual):
    """O dono troca alguém entre editor (lança e edita) e leitor (só vê)."""
    exigir_dono(minha_participacao(sessao, espaco_id, usuario), "mudar o papel dos membros")
    alvo = buscar_membro(sessao, espaco_id, usuario_id)
    if alvo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Membro não encontrado")
    if alvo.papel == Papel.DONO:
        raise HTTPException(status.HTTP_409_CONFLICT, "O papel do dono não muda")
    alvo.papel = Papel(dados.papel)
    sessao.commit()
    return saida_membro(alvo)


@router.delete("/{espaco_id}/membros/{usuario_id}", status_code=status.HTTP_204_NO_CONTENT)
def remover_membro(espaco_id: int, usuario_id: int, sessao: Sessao, usuario: UsuarioAtual):
    """O dono tira alguém, ou a própria pessoa sai. O que ela lançou fica, porque é do espaço."""
    eu = minha_participacao(sessao, espaco_id, usuario)
    if usuario_id != usuario.id:
        exigir_dono(eu, "tirar membros")
    alvo = eu if usuario_id == usuario.id else buscar_membro(sessao, espaco_id, usuario_id)
    if alvo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Membro não encontrado")
    if alvo.papel == Papel.DONO:
        raise HTTPException(status.HTTP_409_CONFLICT, "O dono não sai do espaço. Para encerrar, exclua o espaço")
    sessao.delete(alvo)
    sessao.commit()
