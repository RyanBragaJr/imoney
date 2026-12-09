import { Plus } from "lucide-react";

import { ErroApi, requisitar } from "../api/cliente";
import type { ContasPendentes, TotaisPendentes, Transacao } from "../api/tipos";
import { useApi } from "../api/useApi";
import { useApp } from "../app/useApp";
import { ListaTransacoes } from "../componentes/ListaTransacoes";
import { Valor } from "../componentes/Valor";

function Totais({ titulo, totais }: { titulo: string; totais: TotaisPendentes }) {
  return (
    <article className="cartao estatistica">
      <p className="rotulo-cartao">{titulo}</p>
      <Valor valor={totais.total} className="valor-cartao" />
      <dl>
        <dt>Vencido{totais.quantidade_vencida > 0 && ` (${totais.quantidade_vencida})`}</dt>
        <dd>
          <Valor valor={totais.vencido} />
        </dd>
        <dt>Nos próximos 7 dias</dt>
        <dd>
          <Valor valor={totais.proximos_7_dias} />
        </dd>
      </dl>
    </article>
  );
}

/** Contas a pagar e a receber: o que ainda não saiu (ou entrou) da conta, da que vence primeiro para a última. */
export function Pendentes() {
  const { abrirTransacao, avisarMudanca, mostrarAviso, somenteLeitura } = useApp();
  const totais = useApi<ContasPendentes>("/dashboard/pendentes");
  const lista = useApi<Transacao[]>("/transacoes?pago=false&limite=200");

  async function quitar(transacao: Transacao) {
    try {
      await requisitar(`/transacoes/${transacao.id}`, { method: "PATCH", body: JSON.stringify({ pago: true }) });
      avisarMudanca();
      mostrarAviso(`${transacao.descricao}: ${transacao.tipo === "despesa" ? "paga" : "recebida"}`);
    } catch (falha) {
      mostrarAviso(falha instanceof ErroApi ? falha.message : "Não foi possível marcar como paga.");
    }
  }

  const erro = totais.erro || lista.erro;
  return (
    <section className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>A pagar e receber</h1>
          <p className="subtitulo">
            Boletos, fornecedores e clientes que ainda não pagaram. O saldo só muda quando você marca como pago.
          </p>
        </div>
        {!somenteLeitura && (
          <button type="button" className="botao-principal" onClick={() => abrirTransacao({ tipo: "despesa", pago: false })}>
            <Plus size={18} strokeWidth={2.4} />
            Nova conta a pagar
          </button>
        )}
      </header>

      {erro && (
        <p className="mensagem-erro" role="alert">
          {erro}
        </p>
      )}

      {totais.dados && (
        <div className="grade-pendentes">
          <Totais titulo="A pagar" totais={totais.dados.a_pagar} />
          <Totais titulo="A receber" totais={totais.dados.a_receber} />
        </div>
      )}

      <article className="cartao bloco">
        <h2>Em aberto</h2>
        {lista.dados?.length === 0 ? (
          <p className="estado-vazio">Nada em aberto. Para lançar um boleto ou uma venda a prazo, desmarque “Já foi pago”.</p>
        ) : (
          <ListaTransacoes
            transacoes={lista.dados ?? []}
            comData
            acao={somenteLeitura ? undefined : (transacao) => (
              <button type="button" className="botao-texto" onClick={() => quitar(transacao)}>
                {transacao.tipo === "despesa" ? "Pagar" : "Receber"}
              </button>
            )}
          />
        )}
      </article>
    </section>
  );
}
