import { useContext } from "react";

import { ContextoApp, type EstadoApp } from "./contexto";

/** Acesso à folha de transação, aos avisos, ao "olhinho" e à versão dos dados. */
export function useApp(): EstadoApp {
  const contexto = useContext(ContextoApp);
  if (contexto === null) throw new Error("useApp precisa estar dentro de <ProvedorApp>");
  return contexto;
}
