import { useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { Link } from "react-router";

import { ErroApi, requisitar } from "../api/cliente";
import type { Conta, TipoConta } from "../api/tipos";
import { useApi } from "../api/useApi";
import { useApp } from "../app/useApp";
import { Folha } from "../componentes/Folha";
import { IconeConta } from "../componentes/Icone";
import { SeletorCor } from "../componentes/SeletorCor";
import { Valor } from "../componentes/Valor";
import { lerValor, valorParaEditar } from "../utils/formatar";
import { CORES, NOMES_TIPO_CONTA } from "../utils/visual";

const TIPOS: TipoConta[] = ["corrente", "poupanca", "carteira", "investimento"];

/** Saldo inicial aceita negativo (cheque especial): "-150,00". */
function lerSaldo(texto: string): number | null {
  const limpo = texto.trim();
  if (limpo === "") return 0;
  const negativo = limpo.startsWith("-");
  const valor = lerValor(negativo ? limpo.slice(1) : limpo);
  return valor === null ? null : negativo ? -valor : valor;
}

export function Contas() {
  const { somenteLeitura } = useApp();
  const contas = useApi<Conta[]>("/contas");
  const [folha, setFolha] = useState<{ aberta: boolean; conta: Conta | null; chave: number }>({
    aberta: false,
    conta: null,
    chave: 0,
  });
  const abrir = (conta: Conta | null) => setFolha((f) => ({ aberta: true, conta, chave: f.chave + 1 }));
  const total = (contas.dados ?? []).reduce((soma, c) => soma + c.saldo_atual, 0);

  return (
    <section className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Contas</h1>
          <p className="subtitulo">
            Saldo geral hoje: <Valor valor={total} className="texto-forte" />
          </p>
        </div>
        {!somenteLeitura && (
          <button type="button" className="botao-principal" onClick={() => abrir(null)}>
            <Plus size={18} strokeWidth={2.4} />
            Nova conta
          </button>
        )}
      </header>

      {contas.erro && <p className="mensagem-erro">{contas.erro}</p>}

      <div className={`grade-contas ${contas.carregando ? "atualizando" : ""}`}>
        {(contas.dados ?? []).map((conta) => (
          <article key={conta.id} className="cartao conta-cartao" style={{ "--cor": conta.cor } as CSSProperties}>
            <button type="button" className="conta-editar" onClick={() => abrir(conta)} aria-label={`Editar ${conta.nome}`}>
              <IconeConta tipo={conta.tipo} cor={conta.cor} tamanho="g" />
              <span className="linha-texto">
                <span className="linha-titulo">{conta.nome}</span>
                <span className="linha-detalhe">{NOMES_TIPO_CONTA[conta.tipo]}</span>
              </span>
            </button>
            <Valor valor={conta.saldo_atual} className="valor-cartao" />
            {conta.saldo_previsto !== conta.saldo_atual ? (
              <span className="nota-cartao">
                Previsto com os lançamentos futuros: <Valor valor={conta.saldo_previsto} />
              </span>
            ) : (
              <span className="nota-cartao">Saldo de hoje</span>
            )}
            <Link to={`/transacoes?conta=${conta.id}`} className="link-atalho">
              Ver movimentações
            </Link>
          </article>
        ))}
      </div>

      <FolhaConta key={folha.chave} aberta={folha.aberta} conta={folha.conta} aoFechar={() => setFolha((f) => ({ ...f, aberta: false }))} />
    </section>
  );
}

function FolhaConta({ aberta, conta, aoFechar }: { aberta: boolean; conta: Conta | null; aoFechar: () => void }) {
  const { avisarMudanca, mostrarAviso, somenteLeitura } = useApp();
  const campoNome = useRef<HTMLInputElement>(null);
  const id = useId();
  const [nome, setNome] = useState(conta?.nome ?? "");
  const [tipo, setTipo] = useState<TipoConta>(conta?.tipo ?? "corrente");
  const [saldoTexto, setSaldoTexto] = useState(conta ? valorParaEditar(conta.saldo_inicial) : "");
  const [cor, setCor] = useState(conta?.cor ?? CORES[0]);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const saldo = lerSaldo(saldoTexto);
    if (!nome.trim()) return setErro("Dê um nome para a conta.");
    if (saldo === null) return setErro("Saldo inicial inválido. Use só números, como 1.500,00 (ou -150,00).");

    setEnviando(true);
    setErro("");
    try {
      const corpo = JSON.stringify({ nome: nome.trim(), tipo, saldo_inicial: saldo, cor });
      if (conta) await requisitar(`/contas/${conta.id}`, { method: "PATCH", body: corpo });
      else await requisitar("/contas", { method: "POST", body: corpo });
      aoFechar();
      avisarMudanca();
      mostrarAviso(conta ? "Conta atualizada" : "Conta criada");
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : "Não foi possível salvar.");
    } finally {
      setEnviando(false);
    }
  }

  async function excluir() {
    if (!conta) return;
    try {
      await requisitar(`/contas/${conta.id}`, { method: "DELETE" });
      aoFechar();
      avisarMudanca();
      mostrarAviso("Conta excluída");
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : "Não foi possível excluir.");
    }
  }

  return (
    <Folha
      aberta={aberta}
      titulo={conta ? (somenteLeitura ? "Conta" : "Editar conta") : "Nova conta"}
      somenteLeitura={somenteLeitura}
      aoFechar={aoFechar}
      aoEnviar={salvar}
      focarAoAbrir={conta ? undefined : campoNome}
      rodape={
        <>
          {conta && (
            <button type="button" className="botao-perigo" onClick={excluir}>
              Excluir
            </button>
          )}
          <span className="espaco" />
          <button type="button" className="botao-secundario" onClick={aoFechar}>
            Cancelar
          </button>
          <button type="submit" className="botao-principal" disabled={enviando}>
            {enviando ? "Salvando..." : "Salvar"}
          </button>
        </>
      }
    >
      <div className="campo">
        <label htmlFor={`${id}-nome`}>Nome</label>
        <input ref={campoNome} id={`${id}-nome`} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={50} placeholder="Ex.: Nubank, Itaú, Carteira" />
      </div>

      <fieldset className="campo">
        <legend>Tipo</legend>
        <div className="grade-categorias">
          {TIPOS.map((opcao) => (
            <label key={opcao} className="chip-categoria" style={{ "--cor": cor } as CSSProperties}>
              <input type="radio" name={`${id}-tipo`} value={opcao} checked={tipo === opcao} onChange={() => setTipo(opcao)} />
              <IconeConta tipo={opcao} cor={cor} tamanho="p" />
              <span>{NOMES_TIPO_CONTA[opcao]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="campo">
        <label htmlFor={`${id}-saldo`}>Saldo inicial</label>
        <div className="campo-valor">
          <span aria-hidden="true">R$</span>
          <input id={`${id}-saldo`} inputMode="decimal" value={saldoTexto} onChange={(e) => setSaldoTexto(e.target.value)} placeholder="0,00" aria-describedby={`${id}-saldo-dica`} />
        </div>
        <small id={`${id}-saldo-dica`} className="campo-dica">
          Quanto já tinha nela antes de começar a usar o IMoney.
        </small>
      </div>

      <SeletorCor valor={cor} aoMudar={setCor} />

      {erro && (
        <p className="mensagem-erro" role="alert">
          {erro}
        </p>
      )}
    </Folha>
  );
}
