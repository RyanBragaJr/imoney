import { useId, useState, type CSSProperties, type FormEvent } from "react";
import { Plus, Target } from "lucide-react";

import { ErroApi, requisitar } from "../api/cliente";
import type { Categoria, Meta } from "../api/tipos";
import { useApi } from "../api/useApi";
import { useApp } from "../app/useApp";
import { BarraProgresso } from "../componentes/BarraProgresso";
import { Folha } from "../componentes/Folha";
import { IconeCategoria } from "../componentes/Icone";
import { SeletorMes } from "../componentes/painel/SeletorMes";
import { Valor } from "../componentes/Valor";
import { lerValor, mesAtual, nomeDoMes, valorParaEditar } from "../utils/formatar";
import { nivelDe } from "../utils/visual";

export function Metas() {
  const { somenteLeitura } = useApp();
  const [mes, setMes] = useState(mesAtual);
  const metas = useApi<Meta[]>(`/metas?mes=${mes}`);
  const categorias = useApi<Categoria[]>("/categorias?tipo=despesa").dados ?? [];
  const lista = metas.dados ?? [];
  const semMeta = categorias.filter((c) => !lista.some((m) => m.categoria.id === c.id));
  const limiteTotal = lista.reduce((s, m) => s + m.limite_mensal, 0);
  const gastoTotal = lista.reduce((s, m) => s + m.gasto, 0);

  const [folha, setFolha] = useState<{ aberta: boolean; meta: Meta | null; categoria: Categoria | null; chave: number }>({
    aberta: false,
    meta: null,
    categoria: null,
    chave: 0,
  });
  const abrir = (meta: Meta | null, categoria: Categoria | null = null) =>
    setFolha((f) => ({ aberta: true, meta, categoria, chave: f.chave + 1 }));

  return (
    <section className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Metas de gasto</h1>
          <p className="subtitulo">Um limite por mês em cada categoria. O IMoney avisa quando estiver perto.</p>
        </div>
        {!somenteLeitura && (
          <button type="button" className="botao-principal" onClick={() => abrir(null)} disabled={semMeta.length === 0}>
            <Plus size={18} strokeWidth={2.4} />
            Nova meta
          </button>
        )}
      </header>

      <div className="barra-mes">
        <SeletorMes mes={mes} aoMudar={setMes} />
        {lista.length > 0 && (
          <dl className="totais-mes">
            <div>
              <dt>Gasto nas metas</dt>
              <dd>
                <Valor valor={gastoTotal} />
              </dd>
            </div>
            <div>
              <dt>Limite somado</dt>
              <dd>
                <Valor valor={limiteTotal} />
              </dd>
            </div>
          </dl>
        )}
      </div>

      {metas.erro && <p className="mensagem-erro">{metas.erro}</p>}

      {metas.dados && lista.length === 0 && (
        <div className="cartao estado-vazio">
          <Target size={28} aria-hidden="true" />
          <p>Escolha uma categoria e defina quanto quer gastar nela por mês.</p>
        </div>
      )}

      <div className={`grade-metas ${metas.carregando ? "atualizando" : ""}`}>
        {lista.map((meta) => {
          const fracao = meta.limite_mensal > 0 ? meta.gasto / meta.limite_mensal : 0;
          const nivel = nivelDe(fracao);
          return (
            <button key={meta.id} type="button" className="cartao meta-cartao" onClick={() => abrir(meta)} aria-label={`Editar meta de ${meta.categoria.nome}`}>
              <span className="meta-linha">
                <IconeCategoria icone={meta.categoria.icone} cor={meta.categoria.cor} />
                <span className="linha-titulo">{meta.categoria.nome}</span>
                <span className={`meta-percentual ${nivel}`}>{Math.round(meta.percentual)}%</span>
              </span>
              <span className="meta-valores">
                <Valor valor={meta.gasto} className="valor-cartao" />
                <span className="nota-cartao">
                  de <Valor valor={meta.limite_mensal} />
                </span>
              </span>
              <BarraProgresso fracao={fracao} nivel={nivel} rotulo={`Meta de ${meta.categoria.nome}`} />
              <span className={`nota-cartao meta-situacao ${nivel}`}>
                {meta.restante >= 0 ? (
                  <>
                    Ainda pode gastar <Valor valor={meta.restante} /> em {nomeDoMes(mes, "mes")}
                  </>
                ) : (
                  <>
                    Passou <Valor valor={-meta.restante} /> do limite
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {semMeta.length > 0 && lista.length > 0 && !somenteLeitura && (
        <div className="sugestoes">
          <span className="nota-cartao">Sem meta ainda:</span>
          {semMeta.map((categoria) => (
            <button key={categoria.id} type="button" className="chip-sugestao" onClick={() => abrir(null, categoria)}>
              <IconeCategoria icone={categoria.icone} cor={categoria.cor} tamanho="p" />
              {categoria.nome}
            </button>
          ))}
        </div>
      )}

      <FolhaMeta
        key={folha.chave}
        aberta={folha.aberta}
        meta={folha.meta}
        categoriaInicial={folha.categoria}
        categorias={semMeta}
        aoFechar={() => setFolha((f) => ({ ...f, aberta: false }))}
      />
    </section>
  );
}

function FolhaMeta({
  aberta,
  meta,
  categoriaInicial,
  categorias,
  aoFechar,
}: {
  aberta: boolean;
  meta: Meta | null;
  categoriaInicial: Categoria | null;
  categorias: Categoria[];
  aoFechar: () => void;
}) {
  const { avisarMudanca, mostrarAviso, somenteLeitura } = useApp();
  const id = useId();
  const [categoriaId, setCategoriaId] = useState(String(meta?.categoria.id ?? categoriaInicial?.id ?? ""));
  const [limiteTexto, setLimiteTexto] = useState(meta ? valorParaEditar(meta.limite_mensal) : "");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const limite = lerValor(limiteTexto);
    if (!meta && !categoriaId) return setErro("Escolha a categoria.");
    if (limite === null || limite <= 0) return setErro("Digite o limite por mês.");

    setEnviando(true);
    setErro("");
    try {
      if (meta) {
        await requisitar(`/metas/${meta.id}`, { method: "PATCH", body: JSON.stringify({ limite_mensal: limite }) });
      } else {
        await requisitar("/metas", { method: "POST", body: JSON.stringify({ categoria_id: Number(categoriaId), limite_mensal: limite }) });
      }
      aoFechar();
      avisarMudanca();
      mostrarAviso(meta ? "Meta atualizada" : "Meta criada");
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : "Não foi possível salvar.");
    } finally {
      setEnviando(false);
    }
  }

  async function excluir() {
    if (!meta) return;
    try {
      await requisitar(`/metas/${meta.id}`, { method: "DELETE" });
      aoFechar();
      avisarMudanca();
      mostrarAviso("Meta excluída");
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : "Não foi possível excluir.");
    }
  }

  return (
    <Folha
      aberta={aberta}
      titulo={meta ? `Meta de ${meta.categoria.nome}` : "Nova meta"}
      somenteLeitura={somenteLeitura}
      aoFechar={aoFechar}
      aoEnviar={salvar}
      rodape={
        <>
          {meta && (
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
      {!meta && (
        <fieldset className="campo">
          <legend>Categoria</legend>
          <div className="grade-categorias">
            {categorias.map((categoria) => (
              <label key={categoria.id} className="chip-categoria" style={{ "--cor": categoria.cor } as CSSProperties}>
                <input
                  type="radio"
                  name={`${id}-categoria`}
                  value={categoria.id}
                  checked={categoriaId === String(categoria.id)}
                  onChange={() => setCategoriaId(String(categoria.id))}
                />
                <IconeCategoria icone={categoria.icone} cor={categoria.cor} tamanho="p" />
                <span>{categoria.nome}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="campo">
        <label htmlFor={`${id}-limite`}>Limite por mês</label>
        <div className="campo-valor">
          <span aria-hidden="true">R$</span>
          <input id={`${id}-limite`} inputMode="decimal" value={limiteTexto} onChange={(e) => setLimiteTexto(e.target.value)} placeholder="0,00" />
        </div>
      </div>
      {erro && (
        <p className="mensagem-erro" role="alert">
          {erro}
        </p>
      )}
    </Folha>
  );
}
