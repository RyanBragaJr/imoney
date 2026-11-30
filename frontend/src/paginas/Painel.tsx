import { useAuth } from "../auth/useAuth";
import { Marca } from "../componentes/Marca";

/** Tela principal depois do login. Transações e gráficos entram nas próximas partes. */
export function Painel() {
  const { usuario, sair } = useAuth();
  const primeiroNome = usuario?.nome.split(" ")[0] ?? "";

  return (
    <div className="layout-app">
      <header className="topo-app">
        <Marca />
        <div className="topo-usuario">
          <span>Olá, {primeiroNome}</span>
          <button type="button" className="botao-secundario" onClick={sair}>
            Sair
          </button>
        </div>
      </header>

      <main className="conteudo-app">
        <section className="cartao-vazio">
          <h1>Tudo pronto, {primeiroNome}!</h1>
          <p>Sua conta já foi criada com 10 categorias. Em breve, aqui vão aparecer suas transações e o dashboard.</p>
        </section>
      </main>
    </div>
  );
}
