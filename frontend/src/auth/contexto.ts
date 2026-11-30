import { createContext } from "react";

import type { Usuario } from "../api/tipos";

export type EstadoAuth = {
  usuario: Usuario | null;
  /** true enquanto confere, ao abrir o app, se o login salvo ainda vale */
  carregando: boolean;
  entrar: (email: string, senha: string) => Promise<void>;
  cadastrar: (nome: string, email: string, senha: string) => Promise<void>;
  sair: () => void;
};

export const ContextoAuth = createContext<EstadoAuth | null>(null);
