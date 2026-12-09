import { useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { ChevronRight, Plus } from "lucide-react";

import { ErroApi, requisitar } from "../api/cliente";
import type { Categoria, TipoTransacao } from "../api/tipos";
import { useApi } from "../api/useApi";
import { useApp } from "../app/useApp";
import { Folha } from "../componentes/Folha";
import { IconeCategoria } from "../componentes/Icone";
import { SeletorCor } from "../componentes/SeletorCor";
import { CORES, ICONES_DE_CATEGORIA } from "../utils/visual";

const GRUPOS: { tipo: TipoTransacao; titulo: string }[] = [
  { tipo: "despesa", titulo: "Despesas" },
  { tipo: "receita", titulo: "Receitas" },
];

/** As categorias do espaço: agrupam os lançamentos no painel, nas metas e na DRE. */
export function Categorias() {
  const { somenteLeitura } = useApp();
  const categorias = useApi<Categoria[]>("/categorias");
  const lista = categorias.dados ?? [];
  const [folha, setFolha] = useState<{ aberta: boolean; categoria: Categoria | null; chave: number }>({
    aberta: false,
    categoria: null,
    chave: 0,
  });
  const abrir = (categoria: Categoria | null) => setFolha((f) => ({ aberta: true, categoria, chave: f.chave + 1 }));

  return (
    <section className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Categorias</h1>
          <p className="subtitulo">Agrupam os lançamentos no painel, nas metas e na DRE.</p>
        </div>
        {!somenteLeitura && (
          <button type="button" className="botao-principal" onClick={() => abrir(null)}>
            <Plus size={18} strokeWidth={2.4} />
            Nova categoria
          </button>
        )}
      </header>

      {categorias.erro && <p className="mensagem-erro">{categorias.erro}</p>}

      <div className={`grade-pendentes ${categorias.carregando ? "atualizando" : ""}`}>
        {GRUPOS.map(({ tipo, titulo }) => (
          <article key={tipo} className="cartao bloco">
            <h2>{titulo}</h2>
            <ul className="lista-transacoes">
              {lista
                .filter((categoria) => categoria.tipo === tipo)
                .map((categoria) => (
                  <li key={categoria.id}>
                    <button
                      type="button"
                      className="linha-transacao"
                      onClick={() => abrir(categoria)}
                      aria-label={`${somenteLeitura ? "Ver" : "Editar"} ${categoria.nome}`}
                    >
                      <IconeCategoria icone={categoria.icone} cor={categoria.cor} />
                      <span className="linha-titulo">{categoria.nome}</span>
                      <span />
                      <ChevronRight size={16} className="linha-seta" aria-hidden="true" />
                    </button>
                  </li>
                ))}
            </ul>
          </article>
        ))}
      </div>

      <FolhaCategoria
        key={folha.chave}
        aberta={folha.aberta}
        categoria={folha.categoria}
        aoFechar={() => setFolha((f) => ({ ...f, aberta: false }))}
      />
    </section>
  );
}

type PropsFolha = { aberta: boolean; categoria: Categoria | null; aoFechar: () => void };

export function FolhaCategoria({ aberta, categoria, aoFechar }: PropsFolha) {
  const { avisarMudanca, mostrarAviso, somenteLeitura } = useApp();
  const campoNome = useRef<HTMLInputElement>(null);
  const id = useId();
  const [nome, setNome] = useState(categoria?.nome ?? "");
  const [tipo, setTipo] = useState<TipoTransacao>(categoria?.tipo ?? "despesa");
  const [icone, setIcone] = useState(categoria?.icone ?? "etiqueta");
  const [cor, setCor] = useState(categoria?.cor ?? CORES[0]);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (!nome.trim()) return setErro("Dê um nome para a categoria.");

    setEnviando(true);
    setErro("");
    try {
      // O tipo não muda depois de criada: as transações dela já são daquele tipo
      if (categoria) {
        const corpo = JSON.stringify({ nome: nome.trim(), icone, cor });
        await requisitar(`/categorias/${categoria.id}`, { method: "PATCH", body: corpo });
      } else {
        const corpo = JSON.stringify({ nome: nome.trim(), tipo, icone, cor });
        await requisitar("/categorias", { method: "POST", body: corpo });
      }
      aoFechar();
      avisarMudanca();
      mostrarAviso(categoria ? "Categoria atualizada" : "Categoria criada");
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : "Não foi possível salvar.");
    } finally {
      setEnviando(false);
    }
  }

  async function excluir() {
    if (!categoria) return;
    try {
      await requisitar(`/categorias/${categoria.id}`, { method: "DELETE" });
      aoFechar();
      avisarMudanca();
      mostrarAviso("Categoria excluída");
    } catch (falha) {
      // Em uso por transações: a API explica o que fazer
      setErro(falha instanceof ErroApi ? falha.message : "Não foi possível excluir.");
    }
  }

  return (
    <Folha
      aberta={aberta}
      titulo={categoria ? (somenteLeitura ? "Categoria" : "Editar categoria") : "Nova categoria"}
      aoFechar={aoFechar}
      aoEnviar={salvar}
      focarAoAbrir={categoria ? undefined : campoNome}
      somenteLeitura={somenteLeitura}
      rodape={
        <>
          {categoria && (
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
      {!categoria && (
        <fieldset className="segmentado" style={{ "--indice": tipo === "despesa" ? 0 : 1 } as CSSProperties}>
          <legend>Tipo</legend>
          {GRUPOS.map((grupo) => (
            <label key={grupo.tipo}>
              <input
                type="radio"
                name={`${id}-tipo`}
                value={grupo.tipo}
                checked={tipo === grupo.tipo}
                onChange={() => setTipo(grupo.tipo)}
              />
              {grupo.tipo === "despesa" ? "Despesa" : "Receita"}
            </label>
          ))}
        </fieldset>
      )}

      <div className="campo">
        <label htmlFor={`${id}-nome`}>Nome</label>
        <input
          ref={campoNome}
          id={`${id}-nome`}
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={50}
          placeholder="Ex.: Fornecedores, Impostos, Mercado"
        />
      </div>

      <fieldset className="campo">
        <legend>Ícone</legend>
        <div className="grade-icones">
          {Object.keys(ICONES_DE_CATEGORIA).map((opcao) => (
            <label key={opcao} className="chip-categoria chip-icone" style={{ "--cor": cor } as CSSProperties}>
              <input type="radio" name={`${id}-icone`} value={opcao} checked={icone === opcao} onChange={() => setIcone(opcao)} />
              <IconeCategoria icone={opcao} cor={cor} tamanho="p" />
              <span className="sr-only">{opcao}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <SeletorCor valor={cor} aoMudar={setCor} />

      {erro && (
        <p className="mensagem-erro" role="alert">
          {erro}
        </p>
      )}
    </Folha>
  );
}
