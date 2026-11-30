import { Link } from "react-router";

import type { Transacao } from "../../api/tipos";
import { formatarDinheiro, nomeDoMes } from "../../utils/formatar";

type Props = {
  mes: string;
  itens: Transacao[];
  total: number;
};

/** As 5 transações mais recentes do mês, com atalho para a lista completa já filtrada. */
export function UltimasTransacoes({ mes, itens, total }: Props) {
  return (
    <article className="cartao cartao-grafico">
      <header className="topo-grafico">
        <div>
          <h2>Últimas transações</h2>
          <p>
            {total > 0
              ? `${total} ${total === 1 ? "transação" : "transações"} em ${nomeDoMes(mes, "mes")}`
              : `Nada lançado em ${nomeDoMes(mes, "mes")} ainda.`}
          </p>
        </div>
        {total > 0 ? (
          <Link to={`/transacoes?mes=${mes}`} className="botao-secundario">
            Ver todas
          </Link>
        ) : (
          <Link to="/transacoes?nova=1" className="botao-secundario">
            Adicionar transação
          </Link>
        )}
      </header>

      {itens.length > 0 && (
        <ul className="lista-ultimas">
          {itens.map((transacao) => (
            <li key={transacao.id}>
              <span className="data-curta">{transacao.data.slice(8, 10)}/{transacao.data.slice(5, 7)}</span>
              <span className="texto-ultima">
                <span className="descricao-ultima">{transacao.descricao}</span>
                <span className="categoria-ultima">
                  <span className="bolinha" style={{ background: transacao.categoria.cor }} aria-hidden="true" />
                  {transacao.categoria.nome}
                </span>
              </span>
              <span className={`valor-ultima valor-${transacao.tipo}`}>
                {transacao.tipo === "receita" ? "+ " : "− "}
                {formatarDinheiro(transacao.valor)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
