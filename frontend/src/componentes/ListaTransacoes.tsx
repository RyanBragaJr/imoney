import { ChevronRight } from "lucide-react";

import type { StatusFatura, Transacao } from "../api/tipos";
import { useApp } from "../app/useApp";
import { IconeCategoria } from "./Icone";
import { Valor } from "./Valor";

type Props = {
  transacoes: Transacao[];
  /** Mostra a data em cada linha (no painel); na tela de transações a data vai no cabeçalho do dia */
  comData?: boolean;
};

/** Linhas de transação: ícone da categoria, descrição, de onde saiu e o valor. Tocar abre a edição. */
export function ListaTransacoes({ transacoes, comData = false }: Props) {
  const { abrirTransacao } = useApp();

  return (
    <ul className="lista-transacoes">
      {transacoes.map((transacao) => {
        const origem = transacao.cartao?.nome ?? transacao.conta?.nome ?? "";
        return (
          <li key={transacao.id}>
            <button
              type="button"
              className="linha-transacao"
              onClick={() => abrirTransacao({ transacao })}
              aria-label={`Editar ${transacao.descricao}`}
            >
              <IconeCategoria icone={transacao.categoria.icone} cor={transacao.categoria.cor} />
              <span className="linha-texto">
                <span className="linha-titulo">{transacao.descricao}</span>
                <span className="linha-detalhe">
                  {transacao.categoria.nome}
                  {origem && ` · ${origem}`}
                  {comData && ` · ${transacao.data.slice(8, 10)}/${transacao.data.slice(5, 7)}`}
                </span>
              </span>
              <Valor
                valor={transacao.valor}
                sinal={transacao.tipo === "receita" ? "+" : "−"}
                className={`linha-valor valor-${transacao.tipo}`}
              />
              <ChevronRight size={16} className="linha-seta" aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const SITUACAO: Record<StatusFatura, { texto: string; nivel: string }> = {
  aberta: { texto: "Aberta", nivel: "neutro" },
  fechada: { texto: "Fechada", nivel: "atencao" },
  vencida: { texto: "Vencida", nivel: "critico" },
  paga: { texto: "Paga", nivel: "bom" },
  sem_gastos: { texto: "Sem gastos", nivel: "neutro" },
};

/** Etiqueta da situação da fatura: cor + texto (nunca só a cor). */
export function EtiquetaFatura({ status }: { status: StatusFatura }) {
  const { texto, nivel } = SITUACAO[status];
  return <span className={`etiqueta-status ${nivel}`}>{texto}</span>;
}
