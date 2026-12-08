"""Cria (ou recria) a conta de demonstração com 6 meses de dados realistas.

Uso:  uv run python -m app.demo

Só mexe na conta de demonstração (pelo e-mail); as outras contas do banco ficam como estão.
"""

import os
import random
from datetime import date
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import SessaoLocal, engine
from app.financas import resumo_da_fatura, somar_meses
from app.models import (
    Cartao,
    Categoria,
    Conta,
    Espaco,
    Membro,
    Meta,
    PagamentoFatura,
    Papel,
    TipoConta,
    TipoEspaco,
    TipoTransacao,
    Transacao,
    Usuario,
)
from app.seed import criar_espaco, inicializar_banco
from app.seguranca import gerar_hash

EMAIL = "ryan@imoney.dev"
NOME = "Ryan Amorim"
# Senha só da demonstração (é pública no README); dá para trocar pela variável de ambiente
SENHA = os.environ.get("IMONEY_DEMO_SENHA", "imoney-demo")
MESES = 6

RECEITA, DESPESA = TipoTransacao.RECEITA, TipoTransacao.DESPESA


def centavos(valor: float) -> Decimal:
    return Decimal(str(round(valor, 2)))


def criar_demo(sessao: Session, hoje: date | None = None) -> Espaco:
    hoje = hoje or date.today()
    sorteio = random.Random(2026)  # sempre os mesmos "sorteios": a demo sai igual toda vez

    antigo = sessao.scalar(select(Usuario).where(Usuario.email == EMAIL))
    if antigo is not None:
        # Os espaços de que a demo é dona vão junto, com todos os dados; senão ficariam órfãos
        donos = select(Membro).where(Membro.usuario_id == antigo.id, Membro.papel == Papel.DONO)
        for membro in sessao.scalars(donos).all():
            sessao.delete(membro.espaco)
        sessao.delete(antigo)
        sessao.flush()

    usuario = Usuario(nome=NOME, email=EMAIL, senha_hash=gerar_hash(SENHA))
    sessao.add(usuario)
    espaco = criar_espaco(sessao, usuario, "Pessoal", TipoEspaco.PESSOAL)
    sessao.flush()
    categoria = {c.nome: c for c in sessao.scalars(select(Categoria).where(Categoria.espaco_id == espaco.id))}

    # ---------------------------------------------------------- contas e cartões
    nubank = Conta(espaco=espaco, nome="Nubank", tipo=TipoConta.CORRENTE, saldo_inicial=centavos(2350), cor="#9085e9")
    inter = Conta(espaco=espaco, nome="Inter", tipo=TipoConta.CORRENTE, saldo_inicial=centavos(800), cor="#d95926")
    poupanca = Conta(espaco=espaco, nome="Poupança", tipo=TipoConta.POUPANCA, saldo_inicial=centavos(5000), cor="#199e70")
    carteira = Conta(espaco=espaco, nome="Carteira", tipo=TipoConta.CARTEIRA, saldo_inicial=centavos(400), cor="#8a8a8a")
    cartao_nubank = Cartao(
        espaco=espaco, nome="Cartão Nubank", limite=centavos(4000), dia_fechamento=3, dia_vencimento=10, cor="#9085e9"
    )
    cartao_inter = Cartao(
        espaco=espaco, nome="Cartão Inter", limite=centavos(2500), dia_fechamento=25, dia_vencimento=5, cor="#d95926"
    )
    sessao.add_all([nubank, inter, poupanca, carteira, cartao_nubank, cartao_inter])

    for nome, limite in [("Alimentação", 1100), ("Lazer", 350), ("Transporte", 400), ("Saúde", 250)]:
        sessao.add(Meta(espaco=espaco, categoria=categoria[nome], limite_mensal=centavos(limite)))
    sessao.flush()

    # ---------------------------------------------------------- transações mês a mês
    def lancar(descricao, valor, tipo, dia, nome_categoria, ano, mes, conta=None, cartao=None):
        quando = date(ano, mes, dia)
        if quando > hoje:
            return  # nada de lançamento no futuro na demo
        sessao.add(
            Transacao(
                espaco=espaco,
                descricao=descricao,
                valor=centavos(valor),
                tipo=tipo,
                data=quando,
                categoria=categoria[nome_categoria],
                conta=conta,
                cartao=cartao,
            )
        )

    for passo in range(MESES - 1, -1, -1):
        ano, mes = somar_meses(hoje.year, hoje.month, -passo)

        # Entradas
        lancar("Salário", 3900, RECEITA, 5, "Salário", ano, mes, conta=nubank)
        lancar("Rendimento da poupança", sorteio.uniform(36, 47), RECEITA, 1, "Investimentos", ano, mes, conta=poupanca)
        if mes % 2 == 1:
            projeto = sorteio.choice(["Site para cliente", "Landing page", "Ajuste em sistema", "Dashboard para loja"])
            lancar(projeto, sorteio.choice([700, 900, 1250]), RECEITA, 18, "Freelance", ano, mes, conta=inter)

        # Contas fixas
        lancar("Aluguel", 1350, DESPESA, 7, "Moradia", ano, mes, conta=nubank)
        lancar("Conta de luz", sorteio.uniform(118, 192), DESPESA, 12, "Moradia", ano, mes, conta=nubank)
        lancar("Internet", 99.90, DESPESA, 15, "Moradia", ano, mes, conta=inter)
        lancar("Academia", 109.90, DESPESA, 6, "Saúde", ano, mes, cartao=cartao_inter)
        lancar("Streaming", 44.90, DESPESA, 9, "Lazer", ano, mes, cartao=cartao_nubank)
        lancar("Curso de Go", 89.90, DESPESA, 20, "Educação", ano, mes, cartao=cartao_nubank)
        for dia in (2, 16):
            lancar("Recarga do bilhete", 80, DESPESA, dia, "Transporte", ano, mes, conta=nubank)

        # Gastos do dia a dia
        for dia in (3, 10, 17, 24):
            lancar("Mercado", sorteio.uniform(150, 320), DESPESA, dia, "Alimentação", ano, mes, cartao=cartao_nubank)
        for dia in sorted(sorteio.sample(range(1, 28), sorteio.randint(3, 5))):
            lugar = sorteio.choice(["iFood", "Restaurante", "Lanchonete", "Pizzaria"])
            lancar(lugar, sorteio.uniform(32, 95), DESPESA, dia, "Alimentação", ano, mes, cartao=cartao_nubank)
        for dia in sorted(sorteio.sample(range(1, 28), sorteio.randint(4, 7))):
            lancar("Uber", sorteio.uniform(14, 38), DESPESA, dia, "Transporte", ano, mes, cartao=cartao_inter)
        for dia in sorted(sorteio.sample(range(1, 28), sorteio.randint(2, 3))):
            lancar("Padaria", sorteio.uniform(8, 26), DESPESA, dia, "Alimentação", ano, mes, conta=carteira)
        lancar("Farmácia", sorteio.uniform(25, 90), DESPESA, sorteio.randint(1, 27), "Saúde", ano, mes, cartao=cartao_nubank)
        lazer = sorteio.choice(["Cinema", "Show", "Jogo na Steam", "Barzinho com amigos"])
        lancar(lazer, sorteio.uniform(40, 180), DESPESA, sorteio.randint(1, 27), "Lazer", ano, mes, cartao=cartao_nubank)
        if mes in (8, 12):
            lancar("Presente de aniversário", 120, DESPESA, 22, "Outros", ano, mes, conta=nubank)
        if mes == 9:
            lancar("Livro de algoritmos", 79.90, DESPESA, 11, "Educação", ano, mes, cartao=cartao_nubank)
    sessao.flush()

    # ---------------------------------------------------------- faturas que já venceram são pagas
    for cartao, conta in [(cartao_nubank, nubank), (cartao_inter, inter)]:
        for passo in range(MESES + 1, -1, -1):
            ano, mes = somar_meses(hoje.year, hoje.month, -passo)
            fatura = resumo_da_fatura(sessao, cartao, ano, mes, hoje)
            if fatura.vencimento <= hoje and fatura.restante > 0:
                sessao.add(
                    PagamentoFatura(
                        espaco_id=espaco.id,
                        cartao=cartao,
                        conta=conta,
                        fatura=fatura.mes,
                        valor=fatura.restante,
                        data=fatura.vencimento,
                    )
                )
                sessao.flush()

    sessao.commit()
    return espaco


def principal() -> None:
    inicializar_banco(engine)
    with SessaoLocal() as sessao:
        espaco = criar_demo(sessao)
        quantidade = len(espaco.transacoes)
    print(f"Conta de demonstração pronta: {EMAIL} ({quantidade} transações).")


if __name__ == "__main__":
    principal()
