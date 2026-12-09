import { useId, useRef, useState, type CSSProperties, type FormEvent } from "react";

import { ErroApi, requisitar } from "../api/cliente";
import type { Cartao, Categoria, Conta, TipoTransacao, Transacao } from "../api/tipos";
import type { PedidoFolha } from "../app/contexto";
import { useApp } from "../app/useApp";
import { useAuth } from "../auth/useAuth";
import { hojeIso, lerValor, valorParaEditar } from "../utils/formatar";
import { Folha } from "./Folha";
import { IconeCategoria } from "./Icone";

type Props = {
  aberta: boolean;
  pedido: PedidoFolha;
  categorias: Categoria[];
  contas: Conta[];
  cartoes: Cartao[];
  aoFechar: () => void;
  aoSalvar: (mensagem: string) => void;
  aoExcluir: (transacao: Transacao) => void;
};

type Campo = "descricao" | "valor" | "data" | "categoria" | "origem";

type Valores = {
  descricao: string;
  valorTexto: string;
  data: string;
  categoriaId: string;
  /** "conta:3" ou "cartao:2" */
  origem: string;
  contraparte: string;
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
  if (valores.origem === "") erros.origem = "Escolha a conta ou o cartão.";
  return erros;
}

function origemInicial(pedido: PedidoFolha, contas: Conta[]): string {
  const { transacao } = pedido;
  if (transacao?.cartao) return `cartao:${transacao.cartao.id}`;
  if (transacao?.conta) return `conta:${transacao.conta.id}`;
  if (pedido.cartaoId) return `cartao:${pedido.cartaoId}`;
  return contas[0] ? `conta:${contas[0].id}` : "";
}

/** Criar ou editar uma transação. Abre de qualquer tela (é do app inteiro, não de uma página). */
export function FolhaTransacao({ aberta, pedido, categorias, contas, cartoes, aoFechar, aoSalvar, aoExcluir }: Props) {
  const { transacao } = pedido;
  const { somenteLeitura } = useApp();
  const { usuario } = useAuth();
  const campoDescricao = useRef<HTMLInputElement>(null);
  const id = useId();

  const [tipo, setTipo] = useState<TipoTransacao>(transacao?.tipo ?? pedido.tipo ?? "despesa");
  const [valores, setValores] = useState<Valores>({
    descricao: transacao?.descricao ?? "",
    valorTexto: transacao ? valorParaEditar(transacao.valor) : "",
    data: transacao?.data ?? hojeIso(),
    categoriaId: transacao ? String(transacao.categoria.id) : "",
    origem: origemInicial(pedido, contas),
    contraparte: transacao?.contraparte ?? "",
  });
  const [pago, setPago] = useState(transacao?.pago ?? pedido.pago ?? true);
  const [tocados, setTocados] = useState<Set<Campo>>(new Set());
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const [erroApi, setErroApi] = useState("");
  const [enviando, setEnviando] = useState(false);

  const erros = validar(valores);
  // O erro de um campo só aparece depois que a pessoa passou por ele (ou tentou salvar)
  const erroDe = (campo: Campo) => (tentouSalvar || tocados.has(campo) ? erros[campo] : undefined);
  const tocar = (campo: Campo) => setTocados((atuais) => new Set(atuais).add(campo));
  const mudar = (mudanca: Partial<Valores>) => setValores((atuais) => ({ ...atuais, ...mudanca }));

  const categoriasDoTipo = categorias.filter((c) => c.tipo === tipo);
  // Compra no cartão entra na fatura: quem fica pendente é a fatura, não a compra
  const noCartao = valores.origem.startsWith("cartao:");

  function trocarTipo(novo: TipoTransacao) {
    setTipo(novo);
    const categoria = categorias.find((c) => String(c.id) === valores.categoriaId);
    const mudanca: Partial<Valores> = {};
    if (categoria && categoria.tipo !== novo) mudanca.categoriaId = "";
    // Receita não entra em cartão de crédito
    if (novo === "receita" && valores.origem.startsWith("cartao:")) {
      mudanca.origem = contas[0] ? `conta:${contas[0].id}` : "";
    }
    mudar(mudanca);
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setTentouSalvar(true);
    if (Object.keys(erros).length > 0) return;

    const [onde, idOrigem] = valores.origem.split(":");
    const dados = {
      descricao: valores.descricao.trim(),
      valor: lerValor(valores.valorTexto),
      tipo,
      data: valores.data,
      categoria_id: Number(valores.categoriaId),
      conta_id: onde === "conta" ? Number(idOrigem) : null,
      cartao_id: onde === "cartao" ? Number(idOrigem) : null,
      pago: noCartao || pago,
      // Vazio vai como "" mesmo: na edição, é o que apaga o nome que havia
      contraparte: valores.contraparte.trim(),
    };

    setEnviando(true);
    setErroApi("");
    try {
      if (transacao) {
        await requisitar(`/transacoes/${transacao.id}`, { method: "PATCH", body: JSON.stringify(dados) });
        aoSalvar("Transação atualizada");
      } else {
        await requisitar("/transacoes", { method: "POST", body: JSON.stringify(dados) });
        aoSalvar(tipo === "receita" ? "Receita adicionada" : "Despesa adicionada");
      }
    } catch (falha) {
      setErroApi(falha instanceof ErroApi ? falha.message : "Não foi possível salvar. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Folha
      aberta={aberta}
      titulo={transacao ? (somenteLeitura ? "Transação" : "Editar transação") : "Nova transação"}
      somenteLeitura={somenteLeitura}
      aoFechar={aoFechar}
      aoEnviar={salvar}
      focarAoAbrir={transacao ? undefined : campoDescricao}
      rodape={
        <>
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
        </>
      }
    >
      <fieldset className="segmentado" style={{ "--indice": tipo === "despesa" ? 0 : 1 } as CSSProperties}>
        <legend>Tipo</legend>
        {(["despesa", "receita"] as const).map((opcao) => (
          <label key={opcao}>
            <input
              type="radio"
              name={`${id}-tipo`}
              value={opcao}
              checked={tipo === opcao}
              onChange={() => trocarTipo(opcao)}
            />
            {opcao === "despesa" ? "Despesa" : "Receita"}
          </label>
        ))}
      </fieldset>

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
          <label htmlFor={`${id}-data`}>{pago || noCartao ? "Data" : "Vencimento"}</label>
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

      <div className="campo">
        <label htmlFor={`${id}-contraparte`}>{tipo === "despesa" ? "Fornecedor" : "Cliente"} (opcional)</label>
        <input
          id={`${id}-contraparte`}
          value={valores.contraparte}
          onChange={(e) => mudar({ contraparte: e.target.value })}
          maxLength={120}
          placeholder={tipo === "despesa" ? "Quem recebeu o pagamento" : "Quem pagou"}
        />
      </div>

      <fieldset className="campo">
        <legend>Categoria</legend>
        <div className="grade-categorias">
          {categoriasDoTipo.map((categoria) => (
            <label
              key={categoria.id}
              className="chip-categoria"
              style={{ "--cor": categoria.cor } as CSSProperties}
            >
              <input
                type="radio"
                name={`${id}-categoria`}
                value={categoria.id}
                checked={valores.categoriaId === String(categoria.id)}
                onChange={() => {
                  mudar({ categoriaId: String(categoria.id) });
                  tocar("categoria");
                }}
              />
              <IconeCategoria icone={categoria.icone} cor={categoria.cor} tamanho="p" />
              <span>{categoria.nome}</span>
            </label>
          ))}
        </div>
        {erroDe("categoria") && <small className="campo-erro">{erroDe("categoria")}</small>}
      </fieldset>

      <div className="campo">
        <label htmlFor={`${id}-origem`}>{tipo === "despesa" ? "Pago com" : "Recebido em"}</label>
        <select
          id={`${id}-origem`}
          value={valores.origem}
          onChange={(e) => mudar({ origem: e.target.value })}
          onBlur={() => tocar("origem")}
          aria-invalid={!!erroDe("origem")}
        >
          <option value="" disabled>
            Escolha
          </option>
          <optgroup label="Contas">
            {contas.map((conta) => (
              <option key={conta.id} value={`conta:${conta.id}`}>
                {conta.nome}
              </option>
            ))}
          </optgroup>
          {tipo === "despesa" && cartoes.length > 0 && (
            <optgroup label="Cartões de crédito">
              {cartoes.map((cartao) => (
                <option key={cartao.id} value={`cartao:${cartao.id}`}>
                  {cartao.nome}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        {erroDe("origem") && <small className="campo-erro">{erroDe("origem")}</small>}
      </div>

      {!noCartao && (
        <label className="campo-marcar">
          <input type="checkbox" checked={pago} onChange={(e) => setPago(e.target.checked)} />
          <span>
            {tipo === "despesa" ? "Já foi pago" : "Já foi recebido"}
            <small>Desmarque para lançar como conta a {tipo === "despesa" ? "pagar" : "receber"}.</small>
          </span>
        </label>
      )}

      {transacao?.criado_por && transacao.criado_por.id !== usuario?.id && (
        <p className="texto-folha">Lançada por {transacao.criado_por.nome}.</p>
      )}

      {erroApi && (
        <p className="mensagem-erro" role="alert">
          {erroApi}
        </p>
      )}
    </Folha>
  );
}
