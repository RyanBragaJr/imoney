import { NavLink, Outlet } from "react-router";

import { useAuth } from "../auth/useAuth";
import { Marca } from "./Marca";

/** Topo com logo, menu e botão de sair, comum a todas as telas de quem está logado. */
export function LayoutApp() {
  const { usuario, sair } = useAuth();
  const primeiroNome = usuario?.nome.split(" ")[0] ?? "";

  return (
    <div className="layout-app">
      <header className="topo-app">
        <Marca />
        <nav className="menu-app" aria-label="Seções">
          <NavLink to="/" end>
            Visão geral
          </NavLink>
          <NavLink to="/transacoes">Transações</NavLink>
        </nav>
        <div className="topo-usuario">
          <span>Olá, {primeiroNome}</span>
          <button type="button" className="botao-secundario" onClick={sair}>
            Sair
          </button>
        </div>
      </header>

      <main className="conteudo-app">
        <Outlet />
      </main>
    </div>
  );
}
