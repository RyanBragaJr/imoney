"""Cria (ou recria) a conta de demonstração com 6 meses de dados realistas.

Uso:  uv run python -m app.demo

Só mexe na conta de demonstração (pelo e-mail); as outras contas do banco ficam como estão.
"""

import os
import random
import secrets
from datetime import date, timedelta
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

# A empresa da demonstração: uma pequena software house, com clientes que pagam todo mês
EMPRESA = "Braga Tecnologia"
CLIENTES = [
    ("Clínica Sorriso", 2400),
    ("Mercado Bom Preço", 1900),
    ("Academia Movimento", 2300),
    ("Lima & Souza Advocacia", 2950),
    ("Pet Shop Amigo Fiel", 1650),
    ("Construtora Horizonte", 3200),
]
# Só aparece como membro (leitor) para mostrar os papéis; ninguém entra com ela
CONTADORA = ("Bianca Costa (contadora)", "contadora@imoney.dev")
FINANCEIRO = ("Júlia Martins (financeiro)", "financeiro@imoney.dev")

# A segunda empresa: uma empreiteira de acabamento contratada por construtoras, que recebe por medição.
# Razão social fictícia: Império Braga Construções e Reformas Ltda. As construtoras são reais; os valores, inventados.
CONSTRUTORA = "Império Braga"
# (construtora, preço por m², serviço, a obra dá alojamento?, a obra dá balancim?)
OBRAS = [
    ("Vivaz", 85, "chapisco e massa", True, False),
    ("Rôggar", 110, "massa na fachada", False, True),
    ("Cury", 95, "chapisco e massa", False, False),
    ("Diálogo", 72, "massa e pintura", True, True),
]
CATEGORIAS_OBRA = [
    ("Medições de obra", TipoTransacao.RECEITA, "#199e70", "maleta"),
    ("Alojamento", TipoTransacao.DESPESA, "#e66767", "casa"),
    ("Alimentação", TipoTransacao.DESPESA, "#d55181", "talher"),
    ("Transporte", TipoTransacao.DESPESA, "#9085e9", "onibus"),
    ("Balancim e equipamentos", TipoTransacao.DESPESA, "#199e70", "ferramenta"),
    ("EPI e uniformes", TipoTransacao.DESPESA, "#0ca30c", "roupa"),
    ("Ferramentas", TipoTransacao.DESPESA, "#8a8a8a", "ferramenta"),
]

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
                criado_por=usuario,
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

    pagar_faturas_vencidas(sessao, espaco, [(cartao_nubank, nubank), (cartao_inter, inter)], hoje)
    criar_empresa_demo(sessao, usuario, hoje, sorteio)
    criar_construtora_demo(sessao, usuario, hoje, sorteio)
    sessao.commit()
    return espaco


def pagar_faturas_vencidas(sessao: Session, espaco: Espaco, cartoes_e_contas: list, hoje: date) -> None:
    """Na demo, toda fatura que já venceu foi paga pela conta indicada."""
    for cartao, conta in cartoes_e_contas:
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


def convidar(sessao: Session, espaco: Espaco, pessoa: tuple[str, str], papel: Papel) -> Usuario:
    nome, email = pessoa
    usuario = sessao.scalar(select(Usuario).where(Usuario.email == email))
    if usuario is None:
        # Senha aleatória e descartada: essa conta não é para entrar
        usuario = Usuario(nome=nome, email=email, senha_hash=gerar_hash(secrets.token_urlsafe(24)))
    sessao.add(Membro(espaco=espaco, usuario=usuario, papel=papel))
    return usuario


def criar_empresa_demo(sessao: Session, dono: Usuario, hoje: date, sorteio: random.Random) -> Espaco:
    """Clientes mensais, projetos, folha, impostos e fornecedores; o que vence depois de hoje fica em aberto."""
    empresa = criar_espaco(sessao, dono, EMPRESA, TipoEspaco.EMPRESA)
    sessao.flush()
    categoria = {c.nome: c for c in sessao.scalars(select(Categoria).where(Categoria.espaco_id == empresa.id))}

    convidar(sessao, empresa, CONTADORA, Papel.LEITOR)
    financeiro = convidar(sessao, empresa, FINANCEIRO, Papel.EDITOR)

    conta_pj = Conta(espaco=empresa, nome="Conta PJ", tipo=TipoConta.CORRENTE, saldo_inicial=centavos(12000), cor="#3987e5")
    reserva = Conta(
        espaco=empresa, nome="Reserva de caixa", tipo=TipoConta.INVESTIMENTO, saldo_inicial=centavos(25000), cor="#199e70"
    )
    cartao = Cartao(
        espaco=empresa, nome="Cartão empresarial", limite=centavos(8000), dia_fechamento=28, dia_vencimento=7, cor="#c98500"
    )
    sessao.add_all([conta_pj, reserva, cartao])
    for nome, limite in [("Marketing", 900), ("Fornecedores", 1300)]:
        sessao.add(Meta(espaco=empresa, categoria=categoria[nome], limite_mensal=centavos(limite)))
    sessao.flush()

    def lancar(descricao, valor, tipo, quando, nome_categoria, conta=conta_pj, cartao=None, pago=True, contraparte=None):
        if quando > hoje:
            if cartao is not None:
                return  # compra no cartão não fica pendente
            pago = False  # o que vence depois de hoje é conta a pagar (ou a receber)
        sessao.add(
            Transacao(
                espaco=empresa,
                descricao=descricao,
                valor=centavos(valor),
                tipo=tipo,
                data=quando,
                categoria=categoria[nome_categoria],
                conta=None if cartao else conta,
                cartao=cartao,
                pago=pago,
                contraparte=contraparte,
                # Quem cuida das contas a pagar é o financeiro; as vendas, o dono
                criado_por=financeiro if tipo == DESPESA else dono,
            )
        )

    for passo in range(MESES - 1, -1, -1):
        ano, mes = somar_meses(hoje.year, hoje.month, -passo)
        faturamento = 0
        for cliente, mensalidade in CLIENTES:
            lancar("Mensalidade", mensalidade, RECEITA, date(ano, mes, 10), "Serviços", contraparte=cliente)
            faturamento += mensalidade
        if mes % 2 == 0:
            projeto = sorteio.choice(["site institucional", "loja virtual", "app de agendamento", "sistema de estoque"])
            valor = sorteio.choice([4800, 6500, 9200])
            cliente = CLIENTES[mes % len(CLIENTES)][0]  # sem sorteio: não muda os números do resto da demo
            lancar(f"Projeto: {projeto}", valor, RECEITA, date(ano, mes, 22), "Vendas", contraparte=cliente)
            faturamento += valor

        lancar("Pró-labore", 3500, DESPESA, date(ano, mes, 5), "Folha de pagamento")
        lancar("Salário: desenvolvedora", 4200, DESPESA, date(ano, mes, 5), "Folha de pagamento")
        lancar("Bolsa: estagiário", 1600, DESPESA, date(ano, mes, 5), "Folha de pagamento")
        lancar("Aluguel do coworking", 1400, DESPESA, date(ano, mes, 8), "Aluguel", contraparte="Coworking Centro")
        lancar("Honorários do contador", 450, DESPESA, date(ano, mes, 12), "Fornecedores", contraparte="Costa Contabilidade")
        lancar("DAS (Simples Nacional)", faturamento * 0.06, DESPESA, date(ano, mes, 20), "Impostos", contraparte="Receita Federal")
        lancar("Licenças de software", 260, DESPESA, date(ano, mes, 3), "Fornecedores", cartao=cartao)
        lancar("Servidores na nuvem", sorteio.uniform(380, 520), DESPESA, date(ano, mes, 15), "Fornecedores", cartao=cartao)
        lancar("Anúncios online", sorteio.uniform(500, 850), DESPESA, date(ano, mes, 18), "Marketing", cartao=cartao)

    # Atrasados, para a tela de contas a pagar e receber ter o que mostrar
    lancar(
        "Projeto: app de agendamento (2ª parcela)", 3500, RECEITA, hoje - timedelta(days=6), "Vendas",
        pago=False, contraparte="Clínica Sorriso",
    )
    lancar(
        "Manutenção do ar-condicionado", 380, DESPESA, hoje - timedelta(days=2), "Fornecedores",
        pago=False, contraparte="Clima Frio Refrigeração",
    )
    sessao.flush()

    pagar_faturas_vencidas(sessao, empresa, [(cartao, conta_pj)], hoje)
    return empresa


def criar_construtora_demo(sessao: Session, dono: Usuario, hoje: date, sorteio: random.Random) -> Espaco:
    """Recebe por medição, cerca de 30 dias depois, e paga a equipe e o que a obra não fornece.

    A massa quem paga é a construtora, por isso não aparece aqui. Alojamento e balancim só entram
    nas obras que não dão; equipe, comida, transporte, EPI e ferramentas são sempre da empresa.
    """
    empresa = criar_espaco(sessao, dono, CONSTRUTORA, TipoEspaco.EMPRESA)
    sessao.add_all(Categoria(espaco=empresa, nome=n, tipo=t, cor=c, icone=i) for n, t, c, i in CATEGORIAS_OBRA)
    convidar(sessao, empresa, CONTADORA, Papel.LEITOR)
    sessao.flush()
    categoria = {c.nome: c for c in sessao.scalars(select(Categoria).where(Categoria.espaco_id == empresa.id))}

    conta_pj = Conta(espaco=empresa, nome="Conta PJ", tipo=TipoConta.CORRENTE, saldo_inicial=centavos(30000), cor="#3987e5")
    caixa = Conta(espaco=empresa, nome="Caixa da obra", tipo=TipoConta.CARTEIRA, saldo_inicial=centavos(3000), cor="#8a8a8a")
    sessao.add_all([conta_pj, caixa])

    def lancar(descricao, valor, tipo, quando, nome_categoria, conta=conta_pj, contraparte=None):
        transacao = Transacao(
            espaco=empresa,
            descricao=descricao,
            valor=centavos(valor),
            tipo=tipo,
            data=quando,
            categoria=categoria[nome_categoria],
            conta=conta,
            pago=quando <= hoje,  # o que vence depois de hoje é conta a pagar (ou a receber)
            contraparte=contraparte,
            criado_por=dono,
        )
        sessao.add(transacao)
        return transacao

    medicoes, impostos, medido_antes = [], [], 0
    # Um mês a mais no começo: o que entra no primeiro mês foi medido no anterior
    for passo in range(MESES, -1, -1):
        ano, mes = somar_meses(hoje.year, hoje.month, -passo)
        medido = 0
        for construtora, preco, servico, _, _ in OBRAS:
            metros = sorteio.randint(20, 40) * 10
            medido += metros * preco
            if date(ano, mes, 25) <= hoje:
                descricao = f"Medição {MESES - passo + 1} · {servico} · {metros} m²"
                recebe = date(ano, mes, 25) + timedelta(days=30)
                medicoes.append(lancar(descricao, metros * preco, RECEITA, recebe, "Medições de obra", contraparte=construtora))
        if passo < MESES:
            # A equipe ganha por produção: a folha acompanha a medição que entra no mês
            for dia in (5, 20):
                lancar("Folha quinzenal · pedreiros e ajudantes", medido_antes * 0.24, DESPESA, date(ano, mes, dia), "Folha de pagamento")
            lancar("Marmitas e café da equipe", medido_antes * 0.07, DESPESA, date(ano, mes, 28), "Alimentação")
            lancar("Van da equipe", 2400, DESPESA, date(ano, mes, 10), "Transporte")
            lancar("Combustível", sorteio.uniform(900, 1400), DESPESA, date(ano, mes, 15), "Transporte")
            for construtora, _, _, da_alojamento, da_balancim in OBRAS:
                if not da_alojamento:
                    lancar(f"Aluguel da casa da equipe · obra {construtora}", 3200, DESPESA, date(ano, mes, 8), "Alojamento")
                if not da_balancim:
                    lancar(
                        f"Aluguel de balancim · obra {construtora}", 2900, DESPESA, date(ano, mes, 2),
                        "Balancim e equipamentos", contraparte="Locadora de equipamentos",
                    )
            if mes % 3 == 0:
                lancar("Botas, luvas, capacetes e uniformes", sorteio.uniform(1800, 2600), DESPESA, date(ano, mes, 12), "EPI e uniformes")
            if mes % 2 == 1:
                lancar(
                    "Colheres, desempenadeiras e baldes", sorteio.uniform(180, 420), DESPESA, date(ano, mes, 18),
                    "Ferramentas", conta=caixa,
                )
            lancar("Honorários do contador", 900, DESPESA, date(ano, mes, 12), "Fornecedores", contraparte="Costa Contabilidade")
            das = lancar(
                "DAS (Simples Nacional)", medido_antes * 0.06, DESPESA, date(ano, mes, 20), "Impostos", contraparte="Receita Federal"
            )
            impostos.append(das)
        medido_antes = medido

    # Um atraso de cada lado, para a tela de contas a pagar e receber: a última medição paga da Diálogo e o último DAS
    for lista in ([m for m in medicoes if m.contraparte == "Diálogo"], impostos):
        max((t for t in lista if t.pago), key=lambda t: t.data).pago = False
    sessao.flush()
    return empresa


def principal() -> None:
    inicializar_banco(engine)
    with SessaoLocal() as sessao:
        espaco = criar_demo(sessao)
        quantidade = len(espaco.transacoes)
    print(f"Conta de demonstração pronta: {EMAIL} ({quantidade} transações).")


if __name__ == "__main__":
    principal()
