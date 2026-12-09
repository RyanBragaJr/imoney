import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";

import { ErroApi } from "../api/cliente";
import { useAuth } from "../auth/useAuth";
import { CampoSenha } from "../componentes/CampoSenha";
import { Marca } from "../componentes/Marca";

export function Cadastro() {
  const { usuario, cadastrar } = useAuth();
  const navegar = useNavigate();

  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  if (usuario) return <Navigate to="/" replace />;

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setErro("");

    // Confere antes de chamar a API, para a resposta ser imediata
    if (senha.length < 8) {
      setErro("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }

    setEnviando(true);
    try {
      await cadastrar(nome.trim(), email.trim(), senha);
      navegar("/", { replace: true });
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : "Algo deu errado. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="tela-auth">
      <section className="cartao-auth">
        <Marca tamanho="grande" />
        <h1>Crie sua conta</h1>
        <p className="subtitulo">Leva menos de um minuto. Depois, crie o espaço da sua empresa e chame a sua equipe.</p>

        <form onSubmit={enviar} noValidate>
          <div className="campo">
            <label htmlFor="nome">Nome</label>
            <input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" required autoFocus />
          </div>
          <div className="campo">
            <label htmlFor="email">E-mail</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>
          <CampoSenha
            rotulo="Senha"
            valor={senha}
            aoMudar={setSenha}
            autoComplete="new-password"
            dica="Pelo menos 8 caracteres."
          />

          {erro && (
            <p className="mensagem-erro" role="alert">
              {erro}
            </p>
          )}

          <button type="submit" className="botao-principal" disabled={enviando}>
            {enviando ? "Criando conta..." : "Criar conta"}
          </button>
        </form>

        <p className="troca-auth">
          Já tem conta? <Link to="/entrar">Entrar</Link>
        </p>
      </section>
    </main>
  );
}
