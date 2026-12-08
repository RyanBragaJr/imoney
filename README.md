<div align="center">

# IMoney

**Controle financeiro pessoal e de pequenas empresas: receitas, despesas, contas, cartões de crédito com fatura, metas de gasto e um painel com gráficos.**

![CI](https://github.com/RyanBragajr/imoney/actions/workflows/ci.yml/badge.svg)
![Python](https://img.shields.io/badge/Python_3.13-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?style=flat-square&logo=mysql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

![Painel do IMoney](docs/painel.png)

</div>

## O que ele faz

- **Painel do mês:** saldo geral, receitas e despesas comparadas com o mês anterior, despesas por categoria e fluxo de caixa dos últimos 6 meses.
- **Transações:** cadastro, edição e exclusão, agrupadas por dia, com busca e filtros por tipo, categoria, conta e cartão.
- **Contas e cartões de crédito:** cada compra no cartão cai na fatura certa pelo dia de fechamento, e o pagamento da fatura sai da conta sem contar a despesa duas vezes.
- **Metas de gasto:** um limite por mês em cada categoria, com o quanto ainda dá para gastar.
- **Planilha do Excel:**
  - baixar um modelo com listas das suas categorias e contas;
  - importar `.xlsx` ou `.csv` com prévia linha a linha antes de gravar;
  - baixar todos os seus dados.
- **Pessoal e empresa:** cada pessoa tem o seu espaço pessoal e pode criar o de uma empresa, que começa com categorias de empresa (vendas, fornecedores, impostos...). Os dados de cada espaço ficam separados, e um seletor no menu troca de um para o outro. O dono da empresa chama outras pessoas pelo e-mail, como **editor** (lança e edita) ou **leitor** (só vê).
- **Privacidade na tela:** um "olhinho" esconde os valores quando tem alguém do lado.

| Transações | Cartões de crédito |
| :---: | :---: |
| ![Transações](docs/transacoes.png) | ![Cartões](docs/cartoes.png) |

## Como rodar

### Com Docker (MySQL, API e site de uma vez)

```bash
docker compose up --build
docker compose exec api python -m app.demo   # opcional: cria a conta de demonstração
```

Abra **http://localhost:8090** e entre com `ryan@imoney.dev` / `imoney-demo`, ou crie a sua conta.

### Sem Docker (para desenvolver)

```bash
# API: http://localhost:8000 (documentação em /docs). Sem configurar nada, usa SQLite.
cd backend
uv sync
uv run uvicorn app.main:app --reload

# Site: http://localhost:5173
cd frontend
npm install
npm run dev
```

## Testes

```bash
cd backend
uv run pytest     # 114 testes, num SQLite em memória
```

O CI roda a mesma suíte também num **MySQL 8.4**, além do lint e build do site e do build das imagens Docker. Para rodar no MySQL localmente, aponte `IMONEY_TESTE_DATABASE_URL` para um banco **só de teste**, porque cada teste apaga as tabelas.

## Decisões técnicas

**Segurança**
- Senhas com **Argon2**, login com **JWT**, e o mesmo tempo de resposta para e-mail que não existe, para não revelar quem tem conta.
- Toda rota confere se a pessoa é membro do espaço escolhido e se o dado é daquele espaço. Dado de outro espaço responde 404, como se não existisse (proteção contra IDOR). Membro com papel de leitor só consegue ver.
- 5 senhas erradas em 15 minutos bloqueiam aquele e-mail naquele endereço IP.
- Sem chave configurada, a API gera uma aleatória e guarda no `.env`, que fica fora do git. O cadastro pode ser fechado com `IMONEY_CADASTRO_ABERTO=false`.
- Na importação de planilhas:
  - limite de tamanho e de linhas;
  - proteção contra *zip bomb* e XML malicioso;
  - nenhum texto é gravado como fórmula ao exportar (proteção contra *formula injection*).

**Dados**
- Dinheiro em `Decimal`/`NUMERIC(12,2)`, nunca `float`: os centavos ficam exatos.
- **Migrações com Alembic**, aplicadas quando a API sobe. No SQLite, as chaves estrangeiras são desligadas durante a migração, porque recriar a tabela de usuários apagaria em cascata os dados de todos. Um teste confere que as migrações batem com os modelos.
- Os dados pertencem a um **espaço**, não ao usuário. A migração que criou os espaços deu a cada pessoa um espaço pessoal com o mesmo id dela, então bastou renomear a coluna nas tabelas, sem reescrever nenhum dado. Um teste confere isso num banco antigo.
- O mesmo código roda em SQLite (desenvolvimento e testes) e MySQL (Docker e CI).

**Arquitetura**
- **API:** FastAPI com um router por assunto, schemas Pydantic na entrada e na saída, e SQLAlchemy 2.0.
- **Site:** React 19 + TypeScript, sem biblioteca de UI. Os gráficos são SVG feitos à mão, com paleta conferida para daltonismo.
- **Docker:** o nginx serve o site e repassa `/api` para a API, então não há CORS. Ele também barra uploads grandes antes de chegarem na API, e a API roda sem ser root.

## Estrutura

```
imoney/
├── backend/
│   ├── app/
│   │   ├── routers/       # uma rota por assunto: transações, contas, cartões, metas, planilha...
│   │   ├── models.py      # tabelas (SQLAlchemy)
│   │   ├── schemas.py     # entrada e saída validadas (Pydantic)
│   │   └── financas.py    # regras de saldo das contas e de fatura do cartão
│   ├── migracoes/         # migrações do banco (Alembic)
│   └── tests/
├── frontend/src/
│   ├── paginas/           # Painel, Transações, Contas, Cartões, Metas
│   ├── componentes/       # folhas de cadastro, gráficos, lista de transações
│   └── api/               # cliente da API e tipos
├── docker-compose.yml
└── .github/workflows/ci.yml
```

## Autor

**Ryan Amorim de Castro Santana**, Ciência da Computação · FIAP

[![LinkedIn](https://img.shields.io/badge/LinkedIn-0077B5?style=flat-square)](https://www.linkedin.com/in/ryan-amorim-braga/) [![GitHub](https://img.shields.io/badge/GitHub-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/RyanBragajr)
