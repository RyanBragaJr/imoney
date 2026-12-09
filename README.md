<div align="center">

# IMoney

**Gestão financeira para pequenas empresas: contas a pagar e receber, equipe com papéis, fluxo de caixa e metas de gasto. E, num espaço separado, as suas finanças pessoais.**

![CI](https://github.com/RyanBragajr/imoney/actions/workflows/ci.yml/badge.svg)
![Python](https://img.shields.io/badge/Python_3.13-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?style=flat-square&logo=mysql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

![Painel da empresa no IMoney](docs/painel.png)

</div>

## O que ele faz

**Para a empresa**
- **Contas a pagar e receber:** boletos, fornecedores e clientes que ainda não pagaram. O painel avisa o que venceu e o que vence nos próximos 7 dias, e o saldo da conta só muda quando você marca como pago. Cada lançamento pode levar o nome do cliente ou do fornecedor, e a busca acha por ele.
- **Equipe com papéis:** o dono chama pessoas pelo e-mail como **editor** (lança e edita) ou **leitor** (só vê, bom para o contador). Os dados de cada empresa ficam separados, e cada lançamento guarda quem o fez.
- **Painel de caixa:** saldo das contas, receitas e despesas do mês comparadas com o anterior, despesas por categoria (folha, impostos, fornecedores...) e fluxo de caixa dos últimos 6 meses.
- **DRE simplificada:** receita bruta, despesas por categoria, resultado e margem, mês a mês no ano. Baixa no Excel para mandar ao contador.
- **Cartão empresarial:** cada compra cai na fatura certa pelo dia de fechamento, e o pagamento da fatura sai da conta sem contar a despesa duas vezes.
- **Metas de gasto:** um limite por mês em cada categoria, com o quanto ainda dá para gastar.
- **Planilha do Excel:**
  - baixar um modelo com listas das suas categorias e contas;
  - importar `.xlsx` ou `.csv` com prévia linha a linha antes de gravar;
  - baixar todos os dados, com o cliente ou fornecedor, quem lançou e se já foi pago.

**E para você**
- Um **espaço pessoal**, a um clique no seletor do menu, com as mesmas ferramentas para as suas finanças.
- **Privacidade na tela:** um "olhinho" esconde os valores quando tem alguém do lado.
- **Atalhos de teclado:** `N` lança uma transação e `/` vai direto para a busca.

| A pagar e receber | Equipe com papéis |
| :---: | :---: |
| ![Contas a pagar e receber](docs/pendentes.png) | ![Membros da empresa](docs/membros.png) |

![DRE do ano, mês a mês](docs/dre.png)

## Como rodar

### Com Docker (MySQL, API e site de uma vez)

```bash
docker compose up --build
docker compose exec api python -m app.demo   # opcional: cria a conta de demonstração
```

Abra **http://localhost:8090** e entre com a conta de demonstração, ou crie a sua:

> [!TIP]
> **Conta de demonstração**
> - E-mail: `ryan@imoney.dev`
> - Senha: `imoney-demo`

A demonstração já abre na empresa **Braga Tecnologia**, com 6 meses de dados, contas em aberto e uma contadora como leitora. No seletor do menu há uma segunda empresa, a **Império Braga**, uma empreiteira de reboco e fachada que recebe por medição de obra das construtoras e paga equipe, alojamento e balancim. Os valores da demonstração são inventados.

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
uv run pytest     # 131 testes da API, num SQLite em memória

cd frontend
npm test          # formulários (o valor "49,90", as validações) e o modo leitor, com Vitest
npm run e2e       # no navegador, com Playwright: cria a conta, lança um boleto e paga
```

O teste de ponta a ponta sobe sozinho a API (num SQLite descartável) e o site. O CI roda a suíte da API também num **MySQL 8.4**, além do lint, dos testes e do build do site, do teste no navegador e do build das imagens Docker. Para rodar no MySQL localmente, aponte `IMONEY_TESTE_DATABASE_URL` para um banco **só de teste**, porque cada teste apaga as tabelas.

## Decisões técnicas

**Segurança**
- Senhas com **Argon2**, login com **JWT**, e o mesmo tempo de resposta para e-mail que não existe, para não revelar quem tem conta.
- Toda rota confere se a pessoa é membro do espaço escolhido e se o dado é daquele espaço. Dado de outro espaço responde 404, como se não existisse (proteção contra IDOR). Membro com papel de leitor só consegue ver.
- 5 senhas erradas em 15 minutos bloqueiam aquele e-mail naquele endereço IP. O cadastro e o convite de membros, que precisam avisar quando um e-mail tem (ou não tem) conta, têm o mesmo limite, para ninguém usar os dois para testar uma lista de e-mails.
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
│   ├── paginas/           # Painel, Transações, A pagar e receber, DRE, Contas, Cartões, Metas, Categorias
│   ├── componentes/       # folhas de cadastro, gráficos, lista de transações
│   └── api/               # cliente da API e tipos
├── frontend/e2e/          # teste de ponta a ponta (Playwright)
├── docker-compose.yml
└── .github/workflows/ci.yml
```

## Autor

**Ryan Amorim de Castro Santana**, Ciência da Computação · FIAP

[![LinkedIn](https://img.shields.io/badge/LinkedIn-0077B5?style=flat-square)](https://www.linkedin.com/in/ryan-amorim-braga/) [![GitHub](https://img.shields.io/badge/GitHub-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/RyanBragajr)
