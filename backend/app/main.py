from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import config
from app.database import engine
from app.routers import auth, categorias, dashboard, transacoes
from app.seed import inicializar_banco


@asynccontextmanager
async def ciclo_de_vida(_app: FastAPI):
    # Roda uma vez quando a API sobe
    inicializar_banco(engine)
    yield


app = FastAPI(
    title="FinTrack API",
    description="API do FinTrack, um controle financeiro pessoal: receitas, despesas, categorias e dashboard.",
    version="0.1.0",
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
app.include_router(categorias.router)
app.include_router(transacoes.router)
app.include_router(dashboard.router)


@app.get("/saude", tags=["Sistema"])
def saude():
    """Usado para conferir se a API está no ar."""
    return {"status": "ok"}
