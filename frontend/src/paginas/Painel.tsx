import { useState } from "react";
import { Link } from "react-router";

import type { Cartao, Conta, ContasPendentes, Meta, Resumo, TotalDoMes, TotalPorCategoria, Transacao } from "../api/tipos";
import { useApi } from "../api/useApi";
import { useAuth } from "../auth/useAuth";
import {
  BlocoCartoes,
  BlocoCategorias,
  BlocoContas,
  BlocoFluxo,
  BlocoMetas,
  AvisoPendentes,
  BlocoSaldo,
  BlocoUltimas,
  Estatisticas,
} from "../componentes/painel/Blocos";
import { SeletorMes } from "../componentes/painel/SeletorMes";
import { intervaloDoMes, mesAtual } from "../utils/formatar";

function saudacao(): string {
  const hora = new Date().getHours();
  if (hora >= 5 && hora < 12) return "Bom dia";
  if (hora >= 12 && hora < 18) return "Boa tarde";
  return "Boa noite";
}

const hojePorExtenso = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(
  new Date(),
);

/** Visão geral: saldo, números do mês, gráficos, contas, cartões, metas e últimas transações. */
export function Painel() {
  const { usuario } = useAuth();
  const [mes, setMes] = useState(mesAtual);
  const { inicio, fim } = intervaloDoMes(mes);

  // Cada bloco busca o seu pedaço, em paralelo; trocar de mês mantém o painel antigo até o novo chegar
  const resumo = useApi<Resumo>(`/dashboard/resumo?mes=${mes}`);
  const categorias = useApi<TotalPorCategoria[]>(`/dashboard/por-categoria?mes=${mes}&tipo=despesa`);
  const evolucao = useApi<TotalDoMes[]>(`/dashboard/evolucao?meses=6&ate=${mes}`);
  const contas = useApi<Conta[]>("/contas");
  const cartoes = useApi<Cartao[]>("/cartoes");
  const metas = useApi<Meta[]>(`/metas?mes=${mes}`);
  const ultimas = useApi<Transacao[]>(`/transacoes?inicio=${inicio}&fim=${fim}&limite=6`);
  const pendentes = useApi<ContasPendentes>("/dashboard/pendentes");

  const consultas = [resumo, categorias, evolucao, contas, cartoes, metas, ultimas, pendentes];
  const carregando = consultas.some((c) => c.carregando);
  const erro = consultas.find((c) => c.erro)?.erro;
  const pronto =
    resumo.dados && categorias.dados && evolucao.dados && contas.dados && cartoes.dados && metas.dados && ultimas.dados;
  const primeiroNome = usuario?.nome.split(" ")[0] ?? "";

  return (
    <section className="pagina">
      <header className="painel-topo">
        <div>
          <p className="data-hoje">{hojePorExtenso}</p>
          <h1>
            {saudacao()}, {primeiroNome}
          </h1>
        </div>
        <SeletorMes mes={mes} aoMudar={setMes} />
      </header>

      {erro && (
        <div className="mensagem-erro mensagem-com-acao" role="alert">
          <span>{erro}</span>
          <button type="button" className="botao-texto" onClick={() => consultas.forEach((c) => c.tentarDeNovo())}>
            Tentar de novo
          </button>
        </div>
      )}

      {!pronto ? (
        !erro && <p className="estado-vazio">Carregando seu resumo...</p>
      ) : (
        <div className={`painel-conteudo ${carregando ? "atualizando" : ""}`} aria-busy={carregando}>
          {resumo.dados!.saldo_acumulado === 0 && evolucao.dados!.every((m) => m.receitas === 0 && m.despesas === 0) && (
            <div className="cartao cartao-boas-vindas">
              <div>
                <h2>Comece lançando sua primeira transação</h2>
                <p>Cadastre suas contas e cartões e lance salário, mercado, aluguel... os gráficos ganham vida na hora.</p>
              </div>
              <Link to="/contas" className="botao-principal">
                Cadastrar contas
              </Link>
            </div>
          )}

          {pendentes.dados && <AvisoPendentes pendentes={pendentes.dados} />}

          <div className="grade-resumo">
            <BlocoSaldo resumo={resumo.dados!} contas={contas.dados!} cartoes={cartoes.dados!} />
            <Estatisticas resumo={resumo.dados!} evolucao={evolucao.dados!} />
          </div>

          <div className="grade-graficos">
            <BlocoCategorias itens={categorias.dados!} mes={mes} />
            <BlocoFluxo evolucao={evolucao.dados!} mes={mes} aoSelecionar={setMes} />
          </div>

          <div className="grade-tres">
            <BlocoContas contas={contas.dados!} />
            <BlocoCartoes cartoes={cartoes.dados!} />
            <BlocoMetas metas={metas.dados!} mes={mes} />
          </div>

          <BlocoUltimas transacoes={ultimas.dados!} total={resumo.dados!.quantidade_transacoes} mes={mes} />
        </div>
      )}
    </section>
  );
}
