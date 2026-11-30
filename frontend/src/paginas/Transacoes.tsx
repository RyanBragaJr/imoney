import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";

import { ErroApi, requisitar, requisitarLista } from "../api/cliente";
import type { Pagina, TipoTransacao, Transacao } from "../api/tipos";
import { useCategorias } from "../api/useCategorias";
import { Aviso, type DadosAviso } from "../componentes/Aviso";
import { FolhaTransacao } from "../componentes/FolhaTransacao";
import { ehMesValido, formatarData, formatarDinheiro, intervaloDoMes } from "../utils/formatar";

const POR_PAGINA = 20;

type Filtros = {
  busca: string;
  tipo: "" | TipoTransacao;
  categoriaId: string;
  /** Mês no formato AAAA-MM, ou vazio para todos */
  mes: string;
};

const SEM_FILTROS: Filtros = { busca: "", tipo: "", categoriaId: "", mes: "" };

function montarConsulta(filtros: Filtros, pagina: number): string {
  const parametros = new URLSearchParams({
    limite: String(POR_PAGINA),
    deslocamento: String(pagina * POR_PAGINA),
  });
  if (filtros.busca) parametros.set("busca", filtros.busca);
  if (filtros.tipo) parametros.set("tipo", filtros.tipo);
  if (filtros.categoriaId) parametros.set("categoria_id", filtros.categoriaId);
  if (filtros.mes) {
    const { inicio, fim } = intervaloDoMes(filtros.mes);
    parametros.set("inicio", inicio);
    parametros.set("fim", fim);
  }
  return parametros.toString();
}

// Os links do painel chegam com filtros na URL (ex.: ?mes=2026-11&tipo=despesa&categoria=4)
function filtrosDaUrl(parametros: URLSearchParams): Filtros {
  const tipo = parametros.get("tipo");
  const mes = parametros.get("mes");
  const categoria = parametros.get("categoria");
  return {
    ...SEM_FILTROS,
    tipo: tipo === "receita" || tipo === "despesa" ? tipo : "",
    mes: ehMesValido(mes) ? mes : "",
    categoriaId: categoria && /^\d+$/.test(categoria) ? categoria : "",
  };
}

export function Transacoes() {
  const categorias = useCategorias();
  const [parametros, setParametros] = useSearchParams();
  const [filtros, setFiltros] = useState<Filtros>(() => filtrosDaUrl(parametros));
  const [buscaDigitada, setBuscaDigitada] = useState("");
  const [pagina, setPagina] = useState(0);
  const [resultado, setResultado] = useState<Pagina<Transacao> | null>(null);
  const [erro, setErro] = useState("");
  // Sobe depois de criar, editar ou excluir, para a lista buscar os dados de novo
  const [versao, setVersao] = useState(0);
  // Guarda qual consulta já respondeu: se for diferente da atual, ainda está carregando
  const [consultaRespondida, setConsultaRespondida] = useState<string | null>(null);
  const consulta = montarConsulta(filtros, pagina);
  const chaveDaConsulta = `${consulta}#${versao}`;
  const carregando = consultaRespondida !== chaveDaConsulta;

  // A folha é recriada a cada abertura (chave nova), para começar sempre limpa
  // "?nova=1" (botão "Nova transação" do painel) já abre a folha vazia
  const [folha, setFolha] = useState<{ aberta: boolean; transacao: Transacao | null; chave: number }>(() => ({
    aberta: parametros.get("nova") === "1",
    transacao: null,
    chave: 0,
  }));

  // Tira o "nova=1" da URL depois de abrir a folha: recarregar a página não a reabre
  useEffect(() => {
    if (!parametros.has("nova")) return;
    const semNova = new URLSearchParams(parametros);
    semNova.delete("nova");
    setParametros(semNova, { replace: true });
  }, [parametros, setParametros]);
  const [aviso, setAviso] = useState<DadosAviso | null>(null);

  const recarregar = () => setVersao((v) => v + 1);
  const mostrarAviso = (mensagem: string, acao?: DadosAviso["acao"]) =>
    setAviso({ id: Date.now(), mensagem, acao });
  const esconderAviso = useCallback(() => setAviso(null), []);

  function abrirFolha(transacao: Transacao | null) {
    setFolha((atual) => ({ aberta: true, transacao, chave: atual.chave + 1 }));
  }

  function fecharFolha() {
    setFolha((atual) => ({ ...atual, aberta: false }));
  }

  function aoSalvar(mensagem: string) {
    fecharFolha();
    recarregar();
    mostrarAviso(mensagem);
  }

  // Em vez de perguntar "tem certeza?", exclui na hora e oferece "Desfazer"
  async function excluir(transacao: Transacao) {
    fecharFolha();
    try {
      await requisitar(`/transacoes/${transacao.id}`, { method: "DELETE" });
      // Se era a última da página, volta uma página
      if (resultado?.itens.length === 1 && pagina > 0) setPagina((p) => p - 1);
      recarregar();
      mostrarAviso("Transação excluída", { rotulo: "Desfazer", executar: () => void restaurar(transacao) });
    } catch (falha) {
      mostrarAviso(falha instanceof ErroApi ? falha.message : "Não foi possível excluir.");
    }
  }

  async function restaurar(transacao: Transacao) {
    try {
      const dados = {
        descricao: transacao.descricao,
        valor: transacao.valor,
        tipo: transacao.tipo,
        data: transacao.data,
        categoria_id: transacao.categoria.id,
      };
      await requisitar("/transacoes", { method: "POST", body: JSON.stringify(dados) });
      recarregar();
      mostrarAviso("Transação restaurada");
    } catch (falha) {
      mostrarAviso(falha instanceof ErroApi ? falha.message : "Não foi possível restaurar.");
    }
  }

  function mudarFiltros(mudanca: Partial<Filtros>) {
    setFiltros((atuais) => ({ ...atuais, ...mudanca }));
    setPagina(0);
  }

  // Espera a pessoa parar de digitar por um instante antes de buscar
  useEffect(() => {
    const espera = setTimeout(() => {
      const busca = buscaDigitada.trim();
      setFiltros((atuais) => (atuais.busca === busca ? atuais : { ...atuais, busca }));
      setPagina((atual) => (filtros.busca === busca ? atual : 0));
    }, 300);
    return () => clearTimeout(espera);
  }, [buscaDigitada, filtros.busca]);

  useEffect(() => {
    // Se a pessoa trocar o filtro antes da resposta chegar, a resposta antiga é ignorada
    let ativo = true;
    requisitarLista<Transacao>(`/transacoes?${consulta}`)
      .then((dados) => {
        if (!ativo) return;
        setResultado(dados);
        setErro("");
      })
      .catch((falha) => {
        if (ativo) setErro(falha instanceof ErroApi ? falha.message : "Não foi possível carregar as transações.");
      })
      .finally(() => {
        if (ativo) setConsultaRespondida(chaveDaConsulta);
      });
    return () => {
      ativo = false;
    };
  }, [consulta, chaveDaConsulta]);

  // Com um tipo escolhido, o filtro de categoria mostra só as categorias daquele tipo
  const categoriasDoFiltro = filtros.tipo ? categorias.filter((c) => c.tipo === filtros.tipo) : categorias;
  const temFiltro = buscaDigitada.trim() !== "" || filtros.tipo !== "" || filtros.categoriaId !== "" || filtros.mes !== "";

  function limparFiltros() {
    setBuscaDigitada("");
    setFiltros(SEM_FILTROS);
    setPagina(0);
  }

  const total = resultado?.total ?? 0;
  const totalDePaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const primeiro = total === 0 ? 0 : pagina * POR_PAGINA + 1;
  const ultimo = Math.min(total, (pagina + 1) * POR_PAGINA);

  return (
    <section className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Transações</h1>
          <p className="subtitulo">Todas as suas receitas e despesas, da mais recente para a mais antiga.</p>
        </div>
        <button type="button" className="botao-principal" onClick={() => abrirFolha(null)}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          Nova transação
        </button>
      </header>

      <div className="filtros" role="search">
        <div className="campo campo-busca">
          <label htmlFor="filtro-busca">Buscar</label>
          <input
            id="filtro-busca"
            type="search"
            placeholder="Ex.: mercado, aluguel..."
            value={buscaDigitada}
            onChange={(e) => setBuscaDigitada(e.target.value)}
          />
        </div>
        <div className="campo">
          <label htmlFor="filtro-tipo">Tipo</label>
          <select
            id="filtro-tipo"
            value={filtros.tipo}
            onChange={(e) => {
              const tipo = e.target.value as Filtros["tipo"];
              const categoria = categorias.find((c) => String(c.id) === filtros.categoriaId);
              // Tira a categoria escolhida se ela não for do novo tipo
              const manterCategoria = !tipo || categoria?.tipo === tipo;
              mudarFiltros({ tipo, categoriaId: manterCategoria ? filtros.categoriaId : "" });
            }}
          >
            <option value="">Todos</option>
            <option value="receita">Receitas</option>
            <option value="despesa">Despesas</option>
          </select>
        </div>
        <div className="campo">
          <label htmlFor="filtro-categoria">Categoria</label>
          <select
            id="filtro-categoria"
            value={filtros.categoriaId}
            onChange={(e) => mudarFiltros({ categoriaId: e.target.value })}
          >
            <option value="">Todas</option>
            {categoriasDoFiltro.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.nome}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="filtro-mes">Mês</label>
          <input id="filtro-mes" type="month" value={filtros.mes} onChange={(e) => mudarFiltros({ mes: e.target.value })} />
        </div>
        {temFiltro && (
          <button type="button" className="botao-texto botao-limpar" onClick={limparFiltros}>
            Limpar filtros
          </button>
        )}
      </div>

      {erro && (
        <p className="mensagem-erro" role="alert">
          {erro}
        </p>
      )}

      <div className={`cartao-tabela ${carregando ? "atualizando" : ""}`} aria-busy={carregando}>
        {resultado && resultado.itens.length > 0 ? (
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">Descrição</th>
                <th scope="col">Categoria</th>
                <th scope="col" className="coluna-valor">
                  Valor
                </th>
              </tr>
            </thead>
            <tbody>
              {resultado.itens.map((transacao) => (
                <tr key={transacao.id}>
                  <td className="coluna-data">{formatarData(transacao.data)}</td>
                  <td className="coluna-descricao">
                    <button
                      type="button"
                      className="linha-editar"
                      onClick={() => abrirFolha(transacao)}
                      aria-label={`Editar ${transacao.descricao}`}
                    >
                      {transacao.descricao}
                    </button>
                  </td>
                  <td>
                    <span className="etiqueta-categoria">
                      <span className="bolinha" style={{ background: transacao.categoria.cor }} aria-hidden="true" />
                      {transacao.categoria.nome}
                    </span>
                  </td>
                  <td className={`coluna-valor valor-${transacao.tipo}`}>
                    {transacao.tipo === "receita" ? "+ " : "− "}
                    {formatarDinheiro(transacao.valor)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          !carregando &&
          !erro && (
            <div className="estado-vazio">
              <p>{temFiltro ? "Nenhuma transação com esses filtros." : "Você ainda não tem transações."}</p>
              {temFiltro ? (
                <button type="button" className="botao-secundario" onClick={limparFiltros}>
                  Limpar filtros
                </button>
              ) : (
                <button type="button" className="botao-principal" onClick={() => abrirFolha(null)}>
                  Adicionar a primeira
                </button>
              )}
            </div>
          )
        )}
        {carregando && !resultado && <p className="estado-vazio">Carregando transações...</p>}
      </div>

      {total > 0 && (
        <nav className="paginacao" aria-label="Páginas">
          <span>
            Mostrando {primeiro}–{ultimo} de {total}
          </span>
          <div className="paginacao-botoes">
            <button
              type="button"
              className="botao-secundario"
              onClick={() => setPagina((p) => p - 1)}
              disabled={pagina === 0}
            >
              Anterior
            </button>
            <span>
              {pagina + 1} / {totalDePaginas}
            </span>
            <button
              type="button"
              className="botao-secundario"
              onClick={() => setPagina((p) => p + 1)}
              disabled={pagina + 1 >= totalDePaginas}
            >
              Próxima
            </button>
          </div>
        </nav>
      )}

      <FolhaTransacao
        key={folha.chave}
        aberta={folha.aberta}
        transacao={folha.transacao}
        categorias={categorias}
        aoFechar={fecharFolha}
        aoSalvar={aoSalvar}
        aoExcluir={excluir}
      />

      {aviso && <Aviso key={aviso.id} aviso={aviso} aoSumir={esconderAviso} />}
    </section>
  );
}
