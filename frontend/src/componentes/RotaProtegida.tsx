import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";

import { useAuth } from "../auth/useAuth";

/** Só mostra a página para quem está logado; os outros vão para a tela de entrar. */
export function RotaProtegida({ children }: { children: ReactNode }) {
  const { usuario, carregando } = useAuth();
  const local = useLocation();

  if (carregando) {
    return (
      <div className="carregando-tela" role="status">
        Carregando...
      </div>
    );
  }
  if (usuario === null) {
    // Guarda a página que a pessoa queria, para voltar a ela depois do login
    return <Navigate to="/entrar" replace state={{ de: local.pathname }} />;
  }
  return children;
}
