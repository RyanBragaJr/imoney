import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { armazenamento, requisitar } from "../api/cliente";
import type { RespostaToken, Usuario } from "../api/tipos";

export type EstadoAuth = {
  usuario: Usuario | null;
  /** true enquanto confere, ao abrir o app, se o login salvo ainda vale */
  carregando: boolean;
  entrar: (email: string, senha: string) => Promise<void>;
  cadastrar: (nome: string, email: string, senha: string) => Promise<void>;
  sair: () => void;
};

export const ContextoAuth = createContext<EstadoAuth | null>(null);

export function ProvedorAuth({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(() => armazenamento.lerToken() !== null);

  const sair = useCallback(() => {
    armazenamento.apagarToken();
    setUsuario(null);
  }, []);

  // Ao abrir o app, se há um token salvo, pergunta à API de quem ele é
  useEffect(() => {
    if (armazenamento.lerToken() === null) return;
    requisitar<Usuario>("/auth/eu")
      .then(setUsuario)
      .catch(sair)
      .finally(() => setCarregando(false));
  }, [sair]);

  // Se a API disser que o token venceu no meio do uso, volta para o login
  useEffect(() => {
    window.addEventListener("fintrack:sessao-expirada", sair);
    return () => window.removeEventListener("fintrack:sessao-expirada", sair);
  }, [sair]);

  const guardarSessao = useCallback((resposta: RespostaToken) => {
    armazenamento.salvarToken(resposta.access_token);
    setUsuario(resposta.usuario);
  }, []);

  const entrar = useCallback(
    async (email: string, senha: string) => {
      // O login segue o padrão OAuth2: formulário com "username" e "password"
      const formulario = new URLSearchParams({ username: email, password: senha });
      guardarSessao(await requisitar<RespostaToken>("/auth/login", { method: "POST", body: formulario }));
    },
    [guardarSessao],
  );

  const cadastrar = useCallback(
    async (nome: string, email: string, senha: string) => {
      const corpo = JSON.stringify({ nome, email, senha });
      guardarSessao(await requisitar<RespostaToken>("/auth/cadastro", { method: "POST", body: corpo }));
    },
    [guardarSessao],
  );

  const valor = useMemo(
    () => ({ usuario, carregando, entrar, cadastrar, sair }),
    [usuario, carregando, entrar, cadastrar, sair],
  );

  return <ContextoAuth.Provider value={valor}>{children}</ContextoAuth.Provider>;
}
