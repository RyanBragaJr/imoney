import { useEffect, useState } from "react";
import { Link } from "react-router";

import { ErroApi, requisitar, requisitarLista } from "../api/cliente";
import type { Resumo, TotalDoMes, TotalPorCategoria, Transacao } from "../api/tipos";
import { CartoesResumo } from "../componentes/painel/CartoesResumo";
import { GraficoCategorias } from "../componentes/painel/GraficoCategorias";
import { GraficoEvolucao } from "../componentes/painel/GraficoEvolucao";
import { SeletorMes } from "../componentes/painel/SeletorMes";
import { UltimasTransacoes } from "../componentes/painel/UltimasTransacoes";
import { intervaloDoMes, mesAtual } from "../utils/formatar";

type DadosDoPainel = {
  resumo: Resumo;
  categorias: TotalPorCategoria[];
  evolucao: TotalDoMes[];
  ultimas: Transacao[];
  totalDoMes: number;
};

async function carregarPainel(mes: string): Promise<DadosDoPainel> {
  const { inicio, fim } = intervaloDoMes(mes);
  // As quatro consultas são independentes: vão juntas, em paralelo
  const [resumo, categorias, evolucao, ultimas] = await Promise.all([
    requisitar<Resumo>(`/dashboard/resumo?mes=${mes}`),
    requisitar<TotalPorCategoria[]>(`/dashboard/por-categoria?mes=${mes}&tipo=despesa`),
    requisitar<TotalDoMes[]>(`/dashboard/evolucao?meses=6&ate=${mes}`),
    requisitarLista<Transacao>(`/transacoes?inicio=${inicio}&fim=${fim}&limite=5`),
  ]);
  return { resumo, categorias, evolucao, ultimas: ultimas.itens, totalDoMes: ultimas.total };
}

/** Visão geral: resumo do mês, despesas por categoria, evolução e últimas transações. */
export function Painel() {
  const [mes, setMes] = useState(mesAtual);
  const [dados, setDados] = useState<DadosDoPainel | null>(null);
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);
  // Qual mês já respondeu: se for diferente do escolhido, os dados novos ainda estão chegando
  const [mesRespondido, setMesRespondido] = useState<string | null>(null);
  const chave = `${mes}#${tentativa}`;
  const carregando = mesRespondido !== chave;

  useEffect(() => {
    let ativo = true;
    carregarPainel(mes)
      .then((novos) => {
        if (!ativo) return;
        setDados(novos);
        setErro("");
      })
      .catch((falha) => {
        if (ativo) setErro(falha instanceof ErroApi ? falha.message : "Não foi possível carregar o resumo.");
      })
      .finally(() => {
        if (ativo) setMesRespondido(chave);
      });
    return () => {
      ativo = false;
    };
  }, [mes, chave]);

  // Conta nova de verdade: nada no mês, nada nos últimos meses e saldo total zerado
  // (um mês vazio numa conta que já tem dados não mostra o convite)
  const semNadaAinda =
    dados !== null &&
    dados.resumo.quantidade_transacoes === 0 &&
    dados.resumo.saldo_acumulado === 0 &&
    dados.evolucao.every((m) => m.receitas === 0 && m.despesas === 0);

  return (
    <section className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Visão geral</h1>
          <p className="subtitulo">Para onde foi o seu dinheiro, mês a mês.</p>
        </div>
        <Link to="/transacoes?nova=1" className="botao-principal">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          Nova transação
        </Link>
      </header>

      {/* O filtro de mês fica acima de tudo e vale para o painel inteiro */}
      <SeletorMes mes={mes} aoMudar={setMes} />

      {erro && (
        <div className="mensagem-erro mensagem-com-acao" role="alert">
          <span>{erro}</span>
          <button type="button" className="botao-texto" onClick={() => setTentativa((t) => t + 1)}>
            Tentar de novo
          </button>
        </div>
      )}

      {dados === null && carregando && <p className="estado-vazio">Carregando seu resumo...</p>}

      {dados && (
        // Ao trocar de mês, o painel antigo fica (esmaecido) até o novo chegar: nada pisca nem pula
        <div className={`painel-conteudo ${carregando ? "atualizando" : ""}`} aria-busy={carregando}>
          {semNadaAinda && (
            <div className="cartao cartao-boas-vindas">
              <div>
                <h2>Comece lançando sua primeira transação</h2>
                <p>Salário, mercado, aluguel... Assim que você registrar, os gráficos ganham vida.</p>
              </div>
              <Link to="/transacoes?nova=1" className="botao-principal">
                Adicionar agora
              </Link>
            </div>
          )}

          <CartoesResumo resumo={dados.resumo} evolucao={dados.evolucao} />

          <div className="graficos-grade">
            <GraficoCategorias mes={dados.resumo.mes} itens={dados.categorias} />
            <GraficoEvolucao meses={dados.evolucao} mesSelecionado={dados.resumo.mes} aoSelecionar={setMes} />
          </div>

          <UltimasTransacoes mes={dados.resumo.mes} itens={dados.ultimas} total={dados.totalDoMes} />
        </div>
      )}
    </section>
  );
}
