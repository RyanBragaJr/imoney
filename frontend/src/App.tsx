import { Navigate, Route, Routes } from "react-router";

import { LayoutApp } from "./componentes/LayoutApp";
import { RotaProtegida } from "./componentes/RotaProtegida";
import { Cadastro } from "./paginas/Cadastro";
import { Cartoes } from "./paginas/Cartoes";
import { Categorias } from "./paginas/Categorias";
import { Contas } from "./paginas/Contas";
import { Dre } from "./paginas/Dre";
import { Entrar } from "./paginas/Entrar";
import { Metas } from "./paginas/Metas";
import { Painel } from "./paginas/Painel";
import { Pendentes } from "./paginas/Pendentes";
import { Transacoes } from "./paginas/Transacoes";

export default function App() {
  return (
    <Routes>
      <Route path="/entrar" element={<Entrar />} />
      <Route path="/cadastro" element={<Cadastro />} />
      <Route
        element={
          <RotaProtegida>
            <LayoutApp />
          </RotaProtegida>
        }
      >
        <Route index element={<Painel />} />
        <Route path="transacoes" element={<Transacoes />} />
        <Route path="pendentes" element={<Pendentes />} />
        <Route path="dre" element={<Dre />} />
        <Route path="contas" element={<Contas />} />
        <Route path="cartoes" element={<Cartoes />} />
        <Route path="metas" element={<Metas />} />
        <Route path="categorias" element={<Categorias />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
