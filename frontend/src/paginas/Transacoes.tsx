import { useEffect, useState, type CSSProperties } from "react";
import { FileSpreadsheet, Plus, Search } from "lucide-react";
import { useLocation, useSearchParams } from "react-router";

import type { Cartao, Categoria, Conta, Resumo, TipoTransacao, Transacao } from "../api/tipos";
import { useApi } from "../api/useApi";
import { useApp } from "../app/useApp";
import { FolhaImportar } from "../componentes/FolhaImportar";
import { ListaTransacoes } from "../componentes/ListaTransacoes";
import { SeletorMes } from "../componentes/painel/SeletorMes";
import { Valor } from "../componentes/Valor";
import { ehMesValido, intervaloDoMes, mesAtual } from "../utils/formatar";

// A API entrega até 200 por vez; um mês de uso pessoal fica bem abaixo disso
const LIMITE = 200;

const diaPorExtenso = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });

function nomeDoDia(iso: string): string {
  const [ano, mes, dia] = iso.split("-").map(Number);
  return diaPorExtenso.format(new Date(ano, mes - 1, dia));
}

/** Junta as transações (que já vêm da mais nova para a mais antiga) por dia. */
function agruparPorDia(transacoes: Transacao[]) {
  const grupos = new Map<string, Transacao[]>();
  for (const transacao of transacoes) {
    grupos.set(transacao.data, [...(grupos.get(transacao.data) ?? []), transacao]);
  }
  return [...grupos.entries()].map(([data, itens]) => ({
    data,
    itens,
    saldo: itens.reduce((soma, t) => soma + (t.tipo === "receita" ? t.valor : -t.valor), 0),
  }));
}

export function Transacoes() {
  const { abrirTransacao, somenteLeitura } = useApp();
  const [parametros, setParametros] = useSearchParams();
  // Veio pelo atalho "/" de outra tela: já entra com a busca focada
  const focarBusca = Boolean((useLocation().state as { focarBusca?: boolean } | null)?.focarBusca);

  // Os atalhos do painel chegam com filtros na URL (ex.: ?mes=2026-11&tipo=despesa&categoria=4)
  const [mes, setMes] = useState(() => {
    const daUrl = parametros.get("mes");
    return ehMesValido(daUrl) ? daUrl : mesAtual();
  });
  const [tipo, setTipo] = useState<"" | TipoTransacao>(() => {
    const daUrl = parametros.get("tipo");
    return daUrl === "receita" || daUrl === "despesa" ? daUrl : "";
  });
  const [categoriaId, setCategoriaId] = useState(() => parametros.get("categoria")?.match(/^\d+$/)?.[0] ?? "");
  const [origem, setOrigem] = useState(() => {
    const conta = parametros.get("conta")?.match(/^\d+$/)?.[0];
    const cartao = parametros.get("cartao")?.match(/^\d+$/)?.[0];
    return conta ? `conta:${conta}` : cartao ? `cartao:${cartao}` : "";
  });
  const [buscaDigitada, setBuscaDigitada] = useState("");
  const [busca, setBusca] = useState("");
  const [planilhaAberta, setPlanilhaAberta] = useState(false);

  // "?nova=1" (botão do painel) abre a folha vazia; depois sai da URL para não reabrir ao recarregar
  useEffect(() => {
    if (!parametros.has("nova")) return;
    abrirTransacao();
    const semNova = new URLSearchParams(parametros);
    semNova.delete("nova");
    setParametros(semNova, { replace: true });
  }, [parametros, setParametros, abrirTransacao]);

  // Espera a pessoa parar de digitar por um instante antes de buscar
  useEffect(() => {
    const espera = setTimeout(() => setBusca(buscaDigitada.trim()), 300);
    return () => clearTimeout(espera);
  }, [buscaDigitada]);

  const { inicio, fim } = intervaloDoMes(mes);
  const consulta = new URLSearchParams({ inicio, fim, limite: String(LIMITE) });
  if (tipo) consulta.set("tipo", tipo);
  if (categoriaId) consulta.set("categoria_id", categoriaId);
  if (busca) consulta.set("busca", busca);
  if (origem) {
    const [onde, id] = origem.split(":");
    consulta.set(onde === "conta" ? "conta_id" : "cartao_id", id);
  }

  const lista = useApi<Transacao[]>(`/transacoes?${consulta}`);
  const resumo = useApi<Resumo>(`/dashboard/resumo?mes=${mes}`);
  const categorias = useApi<Categoria[]>("/categorias").dados ?? [];
  const contas = useApi<Conta[]>("/contas").dados ?? [];
  const cartoes = useApi<Cartao[]>("/cartoes").dados ?? [];

  const categoriasDoFiltro = tipo ? categorias.filter((c) => c.tipo === tipo) : categorias;
  const temFiltro = tipo !== "" || categoriaId !== "" || origem !== "" || buscaDigitada.trim() !== "";
  const grupos = agruparPorDia(lista.dados ?? []);
  const indiceTipo = ["", "receita", "despesa"].indexOf(tipo);

  function trocarTipo(novo: "" | TipoTransacao) {
    setTipo(novo);
    const categoria = categorias.find((c) => String(c.id) === categoriaId);
    if (novo && categoria && categoria.tipo !== novo) setCategoriaId("");
  }

  function limparFiltros() {
    setTipo("");
    setCategoriaId("");
    setOrigem("");
    setBuscaDigitada("");
  }

  return (
    <section className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Transações</h1>
          <p className="subtitulo">Tudo o que entrou e saiu, dia a dia.</p>
        </div>
        <div className="pagina-topo-acoes">
          <button type="button" className="botao-secundario" onClick={() => setPlanilhaAberta(true)}>
            <FileSpreadsheet size={18} />
            Planilha
          </button>
          {!somenteLeitura && (
            <button type="button" className="botao-principal" onClick={() => abrirTransacao()}>
              <Plus size={18} strokeWidth={2.4} />
              Nova transação
            </button>
          )}
        </div>
      </header>
      <FolhaImportar aberta={planilhaAberta} aoFechar={() => setPlanilhaAberta(false)} />

      <div className="barra-mes">
        <SeletorMes mes={mes} aoMudar={setMes} />
        {resumo.dados && (
          <dl className="totais-mes">
            <div>
              <dt>Receitas</dt>
              <dd>
                <Valor valor={resumo.dados.receitas} className="valor-receita" />
              </dd>
            </div>
            <div>
              <dt>Despesas</dt>
              <dd>
                <Valor valor={resumo.dados.despesas} className="valor-despesa" />
              </dd>
            </div>
            <div>
              <dt>Saldo</dt>
              <dd>
                <Valor valor={resumo.dados.saldo} />
              </dd>
            </div>
          </dl>
        )}
      </div>

      <div className="filtros" role="search">
        <label className="campo-busca">
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">Buscar na descrição ou no cliente/fornecedor</span>
          <input
            id="busca-transacoes"
            type="search"
            placeholder="Buscar: aluguel, nome do cliente..."
            aria-keyshortcuts="/"
            autoFocus={focarBusca}
            value={buscaDigitada}
            onChange={(e) => setBuscaDigitada(e.target.value)}
          />
          <kbd className="atalho" aria-hidden="true">
            /
          </kbd>
        </label>

        <fieldset className="segmentado segmentado-3" style={{ "--indice": indiceTipo } as CSSProperties}>
          <legend>Tipo</legend>
          {(
            [
              ["", "Todos"],
              ["receita", "Receitas"],
              ["despesa", "Despesas"],
            ] as const
          ).map(([valor, rotulo]) => (
            <label key={valor || "todos"}>
              <input type="radio" name="filtro-tipo" value={valor} checked={tipo === valor} onChange={() => trocarTipo(valor)} />
              {rotulo}
            </label>
          ))}
        </fieldset>

        <label className="campo campo-compacto">
          <span className="sr-only">Categoria</span>
          <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
            <option value="">Todas as categorias</option>
            {categoriasDoFiltro.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.nome}
              </option>
            ))}
          </select>
        </label>

        <label className="campo campo-compacto">
          <span className="sr-only">Conta ou cartão</span>
          <select value={origem} onChange={(e) => setOrigem(e.target.value)}>
            <option value="">Todas as contas e cartões</option>
            <optgroup label="Contas">
              {contas.map((conta) => (
                <option key={conta.id} value={`conta:${conta.id}`}>
                  {conta.nome}
                </option>
              ))}
            </optgroup>
            {cartoes.length > 0 && (
              <optgroup label="Cartões">
                {cartoes.map((cartao) => (
                  <option key={cartao.id} value={`cartao:${cartao.id}`}>
                    {cartao.nome}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>

        {temFiltro && (
          <button type="button" className="botao-texto" onClick={limparFiltros}>
            Limpar filtros
          </button>
        )}
      </div>

      {lista.erro && (
        <div className="mensagem-erro mensagem-com-acao" role="alert">
          <span>{lista.erro}</span>
          <button type="button" className="botao-texto" onClick={lista.tentarDeNovo}>
            Tentar de novo
          </button>
        </div>
      )}

      <div className={`dias ${lista.carregando ? "atualizando" : ""}`} aria-busy={lista.carregando}>
        {lista.dados === null ? (
          !lista.erro && <p className="estado-vazio">Carregando transações...</p>
        ) : grupos.length === 0 ? (
          <div className="cartao estado-vazio">
            <p>{temFiltro ? "Nenhuma transação com esses filtros neste mês." : "Nada lançado neste mês ainda."}</p>
            {temFiltro ? (
              <button type="button" className="botao-secundario" onClick={limparFiltros}>
                Limpar filtros
              </button>
            ) : (
              !somenteLeitura && (
                <button type="button" className="botao-principal" onClick={() => abrirTransacao()}>
                  Lançar a primeira
                </button>
              )
            )}
          </div>
        ) : (
          grupos.map((grupo) => (
            <section key={grupo.data} className="cartao dia" aria-label={nomeDoDia(grupo.data)}>
              <header className="dia-topo">
                <h2>{nomeDoDia(grupo.data)}</h2>
                <Valor valor={grupo.saldo} className={grupo.saldo >= 0 ? "dia-saldo positivo" : "dia-saldo"} />
              </header>
              <ListaTransacoes transacoes={grupo.itens} />
            </section>
          ))
        )}
        {lista.dados && lista.dados.length === LIMITE && (
          <p className="nota-cartao">Mostrando as {LIMITE} mais recentes do mês. Use os filtros para achar as outras.</p>
        )}
      </div>
    </section>
  );
}
