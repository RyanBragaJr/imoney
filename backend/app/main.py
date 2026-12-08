from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import config
from app.database import engine
from app.routers import auth, cartoes, categorias, contas, dashboard, espacos, metas, planilha, transacoes
from app.seed import inicializar_banco


@asynccontextmanager
async def ciclo_de_vida(_app: FastAPI):
    # Roda uma vez quando a API sobe
    inicializar_banco(engine)
    yield


app = FastAPI(
    title="IMoney API",
    description=(
        "API do IMoney, um controle financeiro pessoal: receitas, despesas, categorias, contas, "
        "cartões de crédito com fatura, metas de gasto, dashboard e espaços de empresa com membros."
    ),
    version="0.2.0",
    lifespan=ciclo_de_vida,
)

# Permite que o front-end (que roda em outro endereço) chame a API
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.cors_origens,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Total-Count"],
)

app.include_router(auth.router)
app.include_router(espacos.router)
app.include_router(categorias.router)
app.include_router(contas.router)
app.include_router(cartoes.router)
app.include_router(transacoes.router)
app.include_router(metas.router)
app.include_router(dashboard.router)
app.include_router(planilha.router)


@app.get("/saude", tags=["Sistema"])
def saude():
    """Usado para conferir se a API está no ar."""
    return {"status": "ok"}
