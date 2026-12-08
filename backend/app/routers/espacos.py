from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.dependencias import Sessao, UsuarioAtual
from app.models import Membro, Papel, TipoEspaco
from app.schemas import EspacoCriar, EspacoSaida
from app.seed import criar_conta_padrao, criar_espaco

router = APIRouter(prefix="/espacos", tags=["Espaços"])


def saida(membro: Membro) -> EspacoSaida:
    return EspacoSaida(id=membro.espaco.id, nome=membro.espaco.nome, tipo=membro.espaco.tipo, papel=membro.papel)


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
    membro = sessao.scalar(select(Membro).where(Membro.espaco_id == espaco_id, Membro.usuario_id == usuario.id))
    if membro is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Espaço não encontrado")
    if membro.papel != Papel.DONO:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Só o dono pode excluir o espaço")
    if membro.espaco.tipo == TipoEspaco.PESSOAL:
        raise HTTPException(status.HTTP_409_CONFLICT, "O espaço pessoal não pode ser excluído")
    sessao.delete(membro.espaco)
    sessao.commit()
