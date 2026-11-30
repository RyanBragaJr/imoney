import { Navigate, Route, Routes } from "react-router";

import { RotaProtegida } from "./componentes/RotaProtegida";
import { Cadastro } from "./paginas/Cadastro";
import { Entrar } from "./paginas/Entrar";
import { Painel } from "./paginas/Painel";

export default function App() {
  return (
    <Routes>
      <Route path="/entrar" element={<Entrar />} />
      <Route path="/cadastro" element={<Cadastro />} />
      <Route
        path="/"
        element={
          <RotaProtegida>
            <Painel />
          </RotaProtegida>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
