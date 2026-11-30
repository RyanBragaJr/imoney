import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { ErroApi, requisitar } from "../api/cliente";
import type { Categoria, TipoTransacao, Transacao } from "../api/tipos";
import { hojeIso, lerValor, valorParaEditar } from "../utils/formatar";

type Props = {
  aberta: boolean;
  /** null para uma transação nova */
  transacao: Transacao | null;
  categorias: Categoria[];
  aoFechar: () => void;
  aoSalvar: (mensagem: string) => void;
  aoExcluir: (transacao: Transacao) => void;
};

type Campo = "descricao" | "valor" | "data" | "categoria";

type Valores = {
  descricao: string;
  valorTexto: string;
  data: string;
  categoriaId: string;
};

function validar(valores: Valores): Partial<Record<Campo, string>> {
  const erros: Partial<Record<Campo, string>> = {};
  if (valores.descricao.trim() === "") erros.descricao = "Digite uma descrição.";

  const valor = lerValor(valores.valorTexto);
  if (valores.valorTexto.trim() === "") erros.valor = "Digite o valor.";
  else if (valor === null) erros.valor = "Use só números, como 49,90.";
  else if (valor <= 0) erros.valor = "O valor precisa ser maior que zero.";
  else if (valor >= 10_000_000_000) erros.valor = "Esse valor é alto demais.";

  if (valores.data === "") erros.data = "Escolha a data.";
  if (valores.categoriaId === "") erros.categoria = "Escolha uma categoria.";
  return erros;
}

/** Janela para criar ou editar uma transação. No celular, ela sobe de baixo como uma folha. */
export function FolhaTransacao({ aberta, transacao, categorias, aoFechar, aoSalvar, aoExcluir }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const campoDescricao = useRef<HTMLInputElement>(null);
  const cliqueComecouNoFundo = useRef(false);
  const id = useId();

  const [tipo, setTipo] = useState<TipoTransacao>(transacao?.tipo ?? "despesa");
  const [valores, setValores] = useState<Valores>({
    descricao: transacao?.descricao ?? "",
    valorTexto: transacao ? valorParaEditar(transacao.valor) : "",
    data: transacao?.data ?? hojeIso(),
    categoriaId: transacao ? String(transacao.categoria.id) : "",
  });
  const [tocados, setTocados] = useState<Set<Campo>>(new Set());
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const [erroApi, setErroApi] = useState("");
  const [enviando, setEnviando] = useState(false);

  // O <dialog> nativo cuida do foco, do Esc e da camada escura por trás
  useEffect(() => {
    const elemento = dialogo.current;
    if (!elemento) return;
    if (aberta && !elemento.open) {
      elemento.showModal();
      if (!transacao) campoDescricao.current?.focus();
    }
    if (!aberta && elemento.open) elemento.close();
  }, [aberta, transacao]);

  const erros = validar(valores);
  // Mostra o erro de um campo só depois que a pessoa passou por ele (ou tentou salvar)
  const erroDe = (campo: Campo) => (tentouSalvar || tocados.has(campo) ? erros[campo] : undefined);
  const tocar = (campo: Campo) => setTocados((atuais) => new Set(atuais).add(campo));
  const mudar = (mudanca: Partial<Valores>) => setValores((atuais) => ({ ...atuais, ...mudanca }));

  const categoriasDoTipo = categorias.filter((c) => c.tipo === tipo);

  function trocarTipo(novo: TipoTransacao) {
    setTipo(novo);
    const categoria = categorias.find((c) => String(c.id) === valores.categoriaId);
    if (categoria && categoria.tipo !== novo) mudar({ categoriaId: "" });
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setTentouSalvar(true);
    if (Object.keys(erros).length > 0) return;

    const dados = {
      descricao: valores.descricao.trim(),
      valor: lerValor(valores.valorTexto),
      tipo,
      data: valores.data,
      categoria_id: Number(valores.categoriaId),
    };

    setEnviando(true);
    setErroApi("");
    try {
      if (transacao) {
        await requisitar(`/transacoes/${transacao.id}`, { method: "PATCH", body: JSON.stringify(dados) });
        aoSalvar("Transação atualizada");
      } else {
        await requisitar("/transacoes", { method: "POST", body: JSON.stringify(dados) });
        aoSalvar("Transação adicionada");
      }
    } catch (falha) {
      setErroApi(falha instanceof ErroApi ? falha.message : "Não foi possível salvar. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  const titulo = transacao ? "Editar transação" : "Nova transação";

  return (
    <dialog
      ref={dialogo}
      className="folha"
      aria-labelledby={`${id}-titulo`}
      onClose={aoFechar}
      // Clicar no fundo escuro fecha; arrastar de dentro para fora (selecionando texto) não
      onPointerDown={(e) => {
        cliqueComecouNoFundo.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (cliqueComecouNoFundo.current && e.target === e.currentTarget) aoFechar();
      }}
    >
      <form className="folha-conteudo" onSubmit={salvar} noValidate>
        <div className="folha-topo">
          <h2 id={`${id}-titulo`}>{titulo}</h2>
          <button type="button" className="botao-fechar" onClick={aoFechar} aria-label="Fechar">
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <fieldset className="segmentado">
          <legend>Tipo</legend>
          <label>
            <input
              type="radio"
              name={`${id}-tipo`}
              value="despesa"
              checked={tipo === "despesa"}
              onChange={() => trocarTipo("despesa")}
            />
            Despesa
          </label>
          <label>
            <input
              type="radio"
              name={`${id}-tipo`}
              value="receita"
              checked={tipo === "receita"}
              onChange={() => trocarTipo("receita")}
            />
            Receita
          </label>
        </fieldset>

        <div className="campo">
          <label htmlFor={`${id}-descricao`}>Descrição</label>
          <input
            ref={campoDescricao}
            id={`${id}-descricao`}
            value={valores.descricao}
            onChange={(e) => mudar({ descricao: e.target.value })}
            onBlur={() => tocar("descricao")}
            maxLength={120}
            placeholder={tipo === "despesa" ? "Ex.: Mercado" : "Ex.: Salário"}
            aria-invalid={!!erroDe("descricao")}
            aria-describedby={erroDe("descricao") ? `${id}-descricao-erro` : undefined}
          />
          {erroDe("descricao") && (
            <small id={`${id}-descricao-erro`} className="campo-erro">
              {erroDe("descricao")}
            </small>
          )}
        </div>

        <div className="folha-linha">
          <div className="campo">
            <label htmlFor={`${id}-valor`}>Valor</label>
            <div className="campo-valor">
              <span aria-hidden="true">R$</span>
              <input
                id={`${id}-valor`}
                inputMode="decimal"
                value={valores.valorTexto}
                onChange={(e) => mudar({ valorTexto: e.target.value })}
                onBlur={() => tocar("valor")}
                placeholder="0,00"
                aria-invalid={!!erroDe("valor")}
                aria-describedby={erroDe("valor") ? `${id}-valor-erro` : undefined}
              />
            </div>
            {erroDe("valor") && (
              <small id={`${id}-valor-erro`} className="campo-erro">
                {erroDe("valor")}
              </small>
            )}
          </div>

          <div className="campo">
            <label htmlFor={`${id}-data`}>Data</label>
            <input
              id={`${id}-data`}
              type="date"
              value={valores.data}
              onChange={(e) => mudar({ data: e.target.value })}
              onBlur={() => tocar("data")}
              aria-invalid={!!erroDe("data")}
            />
            {erroDe("data") && <small className="campo-erro">{erroDe("data")}</small>}
          </div>
        </div>

        <div className="campo">
          <label htmlFor={`${id}-categoria`}>Categoria</label>
          <select
            id={`${id}-categoria`}
            value={valores.categoriaId}
            onChange={(e) => {
              mudar({ categoriaId: e.target.value });
              tocar("categoria");
            }}
            onBlur={() => tocar("categoria")}
            aria-invalid={!!erroDe("categoria")}
          >
            <option value="" disabled>
              Escolha uma categoria
            </option>
            {categoriasDoTipo.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.nome}
              </option>
            ))}
          </select>
          {erroDe("categoria") && <small className="campo-erro">{erroDe("categoria")}</small>}
        </div>

        {erroApi && (
          <p className="mensagem-erro" role="alert">
            {erroApi}
          </p>
        )}

        <div className="folha-rodape">
          {transacao && (
            <button type="button" className="botao-perigo" onClick={() => aoExcluir(transacao)}>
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
        </div>
      </form>
    </dialog>
  );
}
