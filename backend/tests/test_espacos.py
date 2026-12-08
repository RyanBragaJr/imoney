"""Espaços: o pessoal de cada um e os de empresa, cada um com os seus dados e os seus membros."""

from sqlalchemy import func, select

from app.database import SessaoLocal
from app.models import Categoria, Membro, Papel


def test_cadastro_ja_cria_o_espaco_pessoal(cliente):
    espacos = cliente.get("/espacos").json()
    assert [(e["nome"], e["tipo"], e["papel"]) for e in espacos] == [("Pessoal", "pessoal", "dono")]


def test_empresa_tem_os_proprios_dados(cliente, criar_transacao):
    criar_transacao(descricao="Mercado de casa")
    empresa = cliente.post("/espacos", json={"nome": "  Ryan Dev Ltda "}).json()
    assert (empresa["nome"], empresa["tipo"], empresa["papel"]) == ("Ryan Dev Ltda", "empresa", "dono")
    na_empresa = {"X-Espaco": str(empresa["id"])}

    # Começa com categorias de empresa e um caixa, não com as do pessoal
    categorias = {c["nome"]: c["id"] for c in cliente.get("/categorias", headers=na_empresa).json()}
    assert "Vendas" in categorias and "Salário" not in categorias
    assert [c["nome"] for c in cliente.get("/contas", headers=na_empresa).json()] == ["Caixa"]

    venda = {"descricao": "Site", "valor": 2500, "tipo": "receita", "data": "2026-11-12", "categoria_id": categorias["Vendas"]}
    assert cliente.post("/transacoes", json=venda, headers=na_empresa).status_code == 201
    assert [t["descricao"] for t in cliente.get("/transacoes", headers=na_empresa).json()] == ["Site"]
    assert [t["descricao"] for t in cliente.get("/transacoes").json()] == ["Mercado de casa"]

    # Sem o cabeçalho, vale o pessoal: lá a categoria da empresa não existe
    assert cliente.post("/transacoes", json=venda).status_code == 422


def test_espaco_de_outra_pessoa_nao_aparece(cliente, outro_cliente):
    empresa = cliente.post("/espacos", json={"nome": "Empresa da Ana"}).json()

    assert outro_cliente.get("/transacoes", headers={"X-Espaco": str(empresa["id"])}).status_code == 404
    assert outro_cliente.delete(f"/espacos/{empresa['id']}").status_code == 404
    assert len(outro_cliente.get("/espacos").json()) == 1


def test_leitor_so_ve(cliente, outro_cliente):
    empresa = cliente.post("/espacos", json={"nome": "Empresa da Ana"}).json()
    bruno = outro_cliente.get("/auth/eu").json()["id"]
    with SessaoLocal() as sessao:  # o convite por e-mail é a próxima parte; aqui o membro entra direto
        sessao.add(Membro(espaco_id=empresa["id"], usuario_id=bruno, papel=Papel.LEITOR))
        sessao.commit()
    na_empresa = {"X-Espaco": str(empresa["id"])}

    assert [e["papel"] for e in outro_cliente.get("/espacos").json()] == ["dono", "leitor"]
    assert outro_cliente.get("/contas", headers=na_empresa).status_code == 200
    resposta = outro_cliente.post("/contas", json={"nome": "Banco"}, headers=na_empresa)
    assert resposta.status_code == 403
    assert resposta.json()["detail"] == "Neste espaço você só pode ver os dados"
    assert outro_cliente.delete(f"/espacos/{empresa['id']}").status_code == 403


def test_excluir_empresa_apaga_os_dados_dela(cliente):
    empresa = cliente.post("/espacos", json={"nome": "Teste"}).json()
    pessoal = cliente.get("/espacos").json()[0]

    assert cliente.delete(f"/espacos/{pessoal['id']}").status_code == 409
    assert cliente.delete(f"/espacos/{empresa['id']}").status_code == 204
    assert cliente.get("/contas", headers={"X-Espaco": str(empresa["id"])}).status_code == 404
    with SessaoLocal() as sessao:
        assert sessao.scalar(select(func.count()).where(Categoria.espaco_id == empresa["id"])) == 0
    assert len(cliente.get("/contas").json()) == 1  # o pessoal continua intacto
