# API do IMoney: FastAPI servida pelo uvicorn
FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.12.6 /uv /usr/local/bin/uv

WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY alembic.ini ./
COPY app ./app
COPY migracoes ./migracoes
ENV PATH="/app/.venv/bin:$PATH" PYTHONPATH=/app

# Roda sem ser root. A pasta /dados (um volume) guarda o .env com a chave dos logins, criada
# sozinha na primeira vez, e o banco SQLite quando não há MySQL
RUN useradd --create-home imoney && mkdir /dados && chown imoney /dados
USER imoney
WORKDIR /dados

EXPOSE 8000
# Atrás do nginx: --proxy-headers faz o limite de tentativas de login enxergar o IP de quem acessa
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
