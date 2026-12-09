import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";

import type { StatusFatura, Transacao } from "../api/tipos";
import { useApp } from "../app/useApp";
import { hojeIso } from "../utils/formatar";
import { IconeCategoria } from "./Icone";
import { Valor } from "./Valor";

type Props = {
  transacoes: Transacao[];
  /** Mostra a data em cada linha (no painel); na tela de transações a data vai no cabeçalho do dia */
  comData?: boolean;
  /** Botão ao lado de cada linha (ex.: "Pagar" na tela de contas pendentes) */
  acao?: (transacao: Transacao) => ReactNode;
};

/** Linhas de transação: ícone da categoria, descrição, de onde saiu e o valor. Tocar abre a edição. */
export function ListaTransacoes({ transacoes, comData = false, acao }: Props) {
  const { abrirTransacao } = useApp();

  return (
    <ul className="lista-transacoes">
      {transacoes.map((transacao) => {
        const origem = transacao.cartao?.nome ?? transacao.conta?.nome ?? "";
        return (
          <li key={transacao.id} className={acao ? "com-acao" : undefined}>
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
                  {!transacao.pago && <EtiquetaPendente transacao={transacao} />}
                  {transacao.contraparte && `${transacao.contraparte} · `}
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
            {acao?.(transacao)}
          </li>
        );
      })}
    </ul>
  );
}

/** Conta a pagar ou a receber: "Vencida" quando a data já passou. */
function EtiquetaPendente({ transacao }: { transacao: Transacao }) {
  const vencida = transacao.data < hojeIso();
  const texto = vencida ? "Vencida" : transacao.tipo === "despesa" ? "A pagar" : "A receber";
  return <span className={`etiqueta-status ${vencida ? "critico" : "atencao"}`}>{texto}</span>;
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
