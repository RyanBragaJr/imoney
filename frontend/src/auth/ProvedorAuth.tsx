import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { armazenamento, requisitar } from "../api/cliente";
import type { Espaco, RespostaToken, Usuario } from "../api/tipos";
import { ContextoAuth } from "./contexto";

export function ProvedorAuth({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(() => armazenamento.lerToken() !== null);

  const sair = useCallback(() => {
    armazenamento.apagarToken();
    armazenamento.salvarEspaco(null); // quem entrar depois neste navegador começa no próprio espaço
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
    window.addEventListener("imoney:sessao-expirada", sair);
    return () => window.removeEventListener("imoney:sessao-expirada", sair);
  }, [sair]);

  const guardarSessao = useCallback(async (resposta: RespostaToken) => {
    armazenamento.salvarToken(resposta.access_token);
    // Quem participa de uma empresa começa nela; o espaço pessoal fica a um clique no seletor
    const espacos = await requisitar<Espaco[]>("/espacos").catch(() => []);
    armazenamento.salvarEspaco(espacos.find((e) => e.tipo === "empresa")?.id ?? null);
    setUsuario(resposta.usuario);
  }, []);

  const entrar = useCallback(
    async (email: string, senha: string) => {
      // O login segue o padrão OAuth2: formulário com "username" e "password"
      const formulario = new URLSearchParams({ username: email, password: senha });
      await guardarSessao(await requisitar<RespostaToken>("/auth/login", { method: "POST", body: formulario }));
    },
    [guardarSessao],
  );

  const cadastrar = useCallback(
    async (nome: string, email: string, senha: string) => {
      const corpo = JSON.stringify({ nome, email, senha });
      await guardarSessao(await requisitar<RespostaToken>("/auth/cadastro", { method: "POST", body: corpo }));
    },
    [guardarSessao],
  );

  const valor = useMemo(
    () => ({ usuario, carregando, entrar, cadastrar, sair }),
    [usuario, carregando, entrar, cadastrar, sair],
  );

  return <ContextoAuth.Provider value={valor}>{children}</ContextoAuth.Provider>;
}
