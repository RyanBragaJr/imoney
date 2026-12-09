import { createContext } from "react";

import type { TipoTransacao, Transacao } from "../api/tipos";

/** O que abrir na folha de transação: uma existente (editar) ou uma nova já com tipo/cartão escolhidos. */
export type PedidoFolha = {
  transacao?: Transacao;
  tipo?: TipoTransacao;
  cartaoId?: number;
  /** false: abre já como conta a pagar (ou a receber) */
  pago?: boolean;
};

export type AcaoAviso = { rotulo: string; executar: () => void };

export type EstadoApp = {
  /** Sobe a cada criação, edição ou exclusão: as telas usam para buscar os dados de novo. */
  versao: number;
  avisarMudanca: () => void;
  abrirTransacao: (pedido?: PedidoFolha) => void;
  mostrarAviso: (mensagem: string, acao?: AcaoAviso) => void;
  /** O "olhinho": quando ligado, os valores aparecem tapados. */
  oculto: boolean;
  alternarOculto: () => void;
  /** Papel de leitor no espaço atual: as telas escondem o que cria, edita ou exclui (a API também barra). */
  somenteLeitura: boolean;
  /** O espaço atual é de uma empresa (e não o pessoal): muda as abas do celular */
  empresa: boolean;
};

export const ContextoApp = createContext<EstadoApp | null>(null);
