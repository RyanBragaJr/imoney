import { useContext } from "react";

import { ContextoAuth, type EstadoAuth } from "./ContextoAuth";

/** Dá acesso a quem está logado e às funções de entrar, cadastrar e sair. */
export function useAuth(): EstadoAuth {
  const contexto = useContext(ContextoAuth);
  if (contexto === null) throw new Error("useAuth precisa estar dentro de <ProvedorAuth>");
  return contexto;
}
