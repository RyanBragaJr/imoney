import { useEffect, useState } from "react";

import { ErroApi, requisitarLista } from "../api/cliente";
import type { Pagina, TipoTransacao, Transacao } from "../api/tipos";
import { useCategorias } from "../api/useCategorias";
import { formatarData, formatarDinheiro, intervaloDoMes } from "../utils/formatar";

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

export function Transacoes() {
  const categorias = useCategorias();
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTROS);
  const [buscaDigitada, setBuscaDigitada] = useState("");
  const [pagina, setPagina] = useState(0);
  const [resultado, setResultado] = useState<Pagina<Transacao> | null>(null);
  const [erro, setErro] = useState("");
  // Guarda qual consulta já respondeu: se for diferente da atual, ainda está carregando
  const [consultaRespondida, setConsultaRespondida] = useState<string | null>(null);
  const consulta = montarConsulta(filtros, pagina);
  const carregando = consultaRespondida !== consulta;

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
        if (ativo) setConsultaRespondida(consulta);
      });
    return () => {
      ativo = false;
    };
  }, [consulta]);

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
                  <td className="coluna-descricao">{transacao.descricao}</td>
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
              {temFiltro && (
                <button type="button" className="botao-secundario" onClick={limparFiltros}>
                  Limpar filtros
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
    </section>
  );
}
