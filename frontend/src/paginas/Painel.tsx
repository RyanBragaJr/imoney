import { Link } from "react-router";

import { useAuth } from "../auth/useAuth";

/** Visão geral. Os cards e gráficos do dashboard entram na parte 6. */
export function Painel() {
  const { usuario } = useAuth();
  const primeiroNome = usuario?.nome.split(" ")[0] ?? "";

  return (
    <section className="cartao-vazio">
      <h1>Tudo pronto, {primeiroNome}!</h1>
      <p>
        Sua conta já vem com 10 categorias. Comece pelas <Link to="/transacoes">transações</Link>; o
        dashboard com gráficos chega em breve.
      </p>
    </section>
  );
}
