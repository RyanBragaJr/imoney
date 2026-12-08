from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import func, select

from app.dependencias import EspacoAtual, Sessao
from app.models import Categoria, Espaco, TipoTransacao, Transacao
from app.schemas import CategoriaAtualizar, CategoriaCriar, CategoriaSaida

router = APIRouter(prefix="/categorias", tags=["Categorias"])


def buscar_ou_404(sessao: Sessao, espaco: Espaco, categoria_id: int) -> Categoria:
    categoria = sessao.get(Categoria, categoria_id)
    # Categoria de outro espaço responde 404, como se não existisse: não revela nada sobre ela
    if categoria is None or categoria.espaco_id != espaco.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Categoria não encontrada")
    return categoria


def garantir_nome_livre(
    sessao: Sessao, espaco: Espaco, nome: str, tipo: TipoTransacao, ignorar_id: int | None = None
) -> None:
    """Não deixa a mesma pessoa ter duas categorias com o mesmo nome no mesmo tipo."""
    consulta = select(Categoria).where(
        Categoria.espaco_id == espaco.id,
        func.lower(Categoria.nome) == nome.lower(),
        Categoria.tipo == tipo,
    )
    if ignorar_id is not None:
        consulta = consulta.where(Categoria.id != ignorar_id)
    if sessao.scalar(consulta) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f'Já existe a categoria "{nome}" em {tipo.value}')


@router.get("", response_model=list[CategoriaSaida])
def listar(sessao: Sessao, espaco: EspacoAtual, tipo: TipoTransacao | None = None):
    consulta = select(Categoria).where(Categoria.espaco_id == espaco.id).order_by(Categoria.tipo, Categoria.nome)
    if tipo is not None:
        consulta = consulta.where(Categoria.tipo == tipo)
    return sessao.scalars(consulta).all()


@router.post("", response_model=CategoriaSaida, status_code=status.HTTP_201_CREATED)
def criar(dados: CategoriaCriar, sessao: Sessao, espaco: EspacoAtual):
    garantir_nome_livre(sessao, espaco, dados.nome, dados.tipo)
    categoria = Categoria(**dados.model_dump(), espaco_id=espaco.id)
    sessao.add(categoria)
    sessao.commit()
    return categoria


@router.patch("/{categoria_id}", response_model=CategoriaSaida)
def atualizar(categoria_id: int, dados: CategoriaAtualizar, sessao: Sessao, espaco: EspacoAtual):
    categoria = buscar_ou_404(sessao, espaco, categoria_id)
    mudancas = dados.model_dump(exclude_unset=True)
    if "nome" in mudancas:
        garantir_nome_livre(sessao, espaco, mudancas["nome"], categoria.tipo, ignorar_id=categoria.id)
    for campo, valor in mudancas.items():
        setattr(categoria, campo, valor)
    sessao.commit()
    return categoria


@router.delete("/{categoria_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir(categoria_id: int, sessao: Sessao, espaco: EspacoAtual):
    categoria = buscar_ou_404(sessao, espaco, categoria_id)
    em_uso = sessao.scalar(select(func.count()).where(Transacao.categoria_id == categoria.id))
    if em_uso:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"A categoria está em uso por {em_uso} transação(ões). Mova ou exclua essas transações antes.",
        )
    sessao.delete(categoria)
    sessao.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
