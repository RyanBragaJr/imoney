import { useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, CreditCard, Pencil, Plus } from "lucide-react";

import { ErroApi, requisitar } from "../api/cliente";
import type { Cartao, Conta, FaturaDetalhe } from "../api/tipos";
import { useApi } from "../api/useApi";
import { useApp } from "../app/useApp";
import { BarraProgresso } from "../componentes/BarraProgresso";
import { Folha } from "../componentes/Folha";
import { EtiquetaFatura, ListaTransacoes } from "../componentes/ListaTransacoes";
import { SeletorCor } from "../componentes/SeletorCor";
import { Valor } from "../componentes/Valor";
import { formatarData, hojeIso, lerValor, nomeDoMes, somarMeses, valorParaEditar } from "../utils/formatar";
import { CORES } from "../utils/visual";

export function Cartoes() {
  const { abrirTransacao, somenteLeitura } = useApp();
  const cartoes = useApi<Cartao[]>("/cartoes");
  const lista = cartoes.dados ?? [];
  const [escolhidoId, setEscolhidoId] = useState<number | null>(null);
  const escolhido = lista.find((c) => c.id === escolhidoId) ?? lista[0] ?? null;

  const [folhaCartao, setFolhaCartao] = useState<{ aberta: boolean; cartao: Cartao | null; chave: number }>({
    aberta: false,
    cartao: null,
    chave: 0,
  });
  const abrirCartao = (cartao: Cartao | null) => setFolhaCartao((f) => ({ aberta: true, cartao, chave: f.chave + 1 }));

  return (
    <section className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Cartões de crédito</h1>
          <p className="subtitulo">As compras entram na fatura pelo dia de fechamento de cada cartão.</p>
        </div>
        {!somenteLeitura && (
          <button type="button" className="botao-principal" onClick={() => abrirCartao(null)}>
            <Plus size={18} strokeWidth={2.4} />
            Novo cartão
          </button>
        )}
      </header>

      {cartoes.erro && <p className="mensagem-erro">{cartoes.erro}</p>}

      {cartoes.dados && lista.length === 0 && (
        <div className="cartao estado-vazio">
          <CreditCard size={28} aria-hidden="true" />
          <p>Cadastre seu cartão para acompanhar a fatura e o limite.</p>
          {!somenteLeitura && (
            <button type="button" className="botao-principal" onClick={() => abrirCartao(null)}>
              Adicionar cartão
            </button>
          )}
        </div>
      )}

      {lista.length > 0 && (
        <div className="grade-cartoes" role="list">
          {lista.map((cartao) => (
            <button
              key={cartao.id}
              type="button"
              role="listitem"
              className={`plastico ${escolhido?.id === cartao.id ? "escolhido" : ""}`}
              style={{ "--cor": cartao.cor } as CSSProperties}
              onClick={() => setEscolhidoId(cartao.id)}
              aria-pressed={escolhido?.id === cartao.id}
            >
              <span className="plastico-topo">
                <strong>{cartao.nome}</strong>
                <CreditCard size={20} aria-hidden="true" />
              </span>
              <span className="plastico-rotulo">Disponível</span>
              <Valor valor={cartao.disponivel} className="plastico-valor" />
              <BarraProgresso fracao={cartao.limite > 0 ? cartao.limite_usado / cartao.limite : 0} rotulo={`Limite usado do ${cartao.nome}`} />
              <span className="plastico-rodape">
                <span>
                  Limite <Valor valor={cartao.limite} />
                </span>
                <span>
                  Fecha dia {cartao.dia_fechamento} · vence dia {cartao.dia_vencimento}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      {escolhido && (
        <DetalheFatura
          key={escolhido.id}
          cartao={escolhido}
          aoEditar={() => abrirCartao(escolhido)}
          aoNovaCompra={() => abrirTransacao({ tipo: "despesa", cartaoId: escolhido.id })}
        />
      )}

      <FolhaCartao
        key={folhaCartao.chave}
        aberta={folhaCartao.aberta}
        cartao={folhaCartao.cartao}
        aoFechar={() => setFolhaCartao((f) => ({ ...f, aberta: false }))}
      />
    </section>
  );
}

/** Uma fatura do cartão: navega entre meses, mostra totais, situação e compras, e deixa pagar. */
function DetalheFatura({ cartao, aoEditar, aoNovaCompra }: { cartao: Cartao; aoEditar: () => void; aoNovaCompra: () => void }) {
  // Começa pela fatura que pede atenção: a fechada sem pagar, ou a que está aberta
  const [mes, setMes] = useState((cartao.fatura_fechada ?? cartao.fatura_atual).mes);
  const fatura = useApi<FaturaDetalhe>(`/cartoes/${cartao.id}/faturas/${mes}`);
  const [folhaPagamento, setFolhaPagamento] = useState({ aberta: false, chave: 0 });
  const { somenteLeitura } = useApp();
  const dados = fatura.dados;

  return (
    <section className={`cartao bloco fatura ${fatura.carregando ? "atualizando" : ""}`} aria-label={`Fatura do ${cartao.nome}`}>
      <header className="fatura-topo">
        <div className="seletor-mes" role="group" aria-label="Fatura exibida">
          <button type="button" className="seta-mes" onClick={() => setMes(somarMeses(mes, -1))} aria-label="Fatura anterior">
            <ChevronLeft size={18} />
          </button>
          <span className="rotulo-mes">Fatura de {nomeDoMes(mes, "mes")}</span>
          <button type="button" className="seta-mes" onClick={() => setMes(somarMeses(mes, 1))} aria-label="Próxima fatura">
            <ChevronRight size={18} />
          </button>
        </div>
        {!somenteLeitura && (
          <div className="fatura-acoes">
            <button type="button" className="botao-secundario" onClick={aoEditar}>
              <Pencil size={15} />
              Editar cartão
            </button>
            <button type="button" className="botao-secundario" onClick={aoNovaCompra}>
              <Plus size={16} />
              Nova compra
            </button>
          </div>
        )}
      </header>

      {fatura.erro && <p className="mensagem-erro">{fatura.erro}</p>}

      {dados && (
        <>
          <div className="fatura-resumo">
            <div>
              <span className="rotulo-cartao">Total da fatura</span>
              <Valor valor={dados.total} className="valor-heroi valor-fatura" />
              <span className="nota-cartao">
                Compras de {formatarData(dados.inicio)} a {formatarData(dados.fechamento)} · vence {formatarData(dados.vencimento)}
              </span>
            </div>
            <div className="fatura-situacao">
              <EtiquetaFatura status={dados.status} />
              {dados.pago > 0 && (
                <span className="nota-cartao">
                  Pago: <Valor valor={dados.pago} />
                </span>
              )}
              {dados.restante > 0 && !somenteLeitura && (
                <button
                  type="button"
                  className="botao-principal"
                  onClick={() => setFolhaPagamento((f) => ({ aberta: true, chave: f.chave + 1 }))}
                >
                  Pagar <Valor valor={dados.restante} />
                </button>
              )}
            </div>
          </div>

          {dados.transacoes.length > 0 ? (
            <ListaTransacoes transacoes={dados.transacoes} comData />
          ) : (
            <p className="vazio-bloco">Nenhuma compra nesta fatura.</p>
          )}

          <FolhaPagamento
            key={folhaPagamento.chave}
            aberta={folhaPagamento.aberta}
            cartao={cartao}
            fatura={dados}
            aoFechar={() => setFolhaPagamento((f) => ({ ...f, aberta: false }))}
          />
        </>
      )}
    </section>
  );
}

function FolhaPagamento({ aberta, cartao, fatura, aoFechar }: { aberta: boolean; cartao: Cartao; fatura: FaturaDetalhe; aoFechar: () => void }) {
  const { avisarMudanca, mostrarAviso } = useApp();
  const contas = useApi<Conta[]>("/contas").dados ?? [];
  const id = useId();
  const [contaId, setContaId] = useState("");
  const [valorTexto, setValorTexto] = useState(valorParaEditar(fatura.restante));
  const [data, setData] = useState(hojeIso());
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const contaEscolhida = contaId || (contas[0] ? String(contas[0].id) : "");

  async function pagar(evento: FormEvent) {
    evento.preventDefault();
    const valor = lerValor(valorTexto);
    if (!contaEscolhida) return setErro("Escolha de qual conta sai o dinheiro.");
    if (valor === null || valor <= 0) return setErro("Digite um valor maior que zero.");

    setEnviando(true);
    setErro("");
    try {
      await requisitar(`/cartoes/${cartao.id}/faturas/${fatura.mes}/pagamento`, {
        method: "POST",
        body: JSON.stringify({ conta_id: Number(contaEscolhida), valor, data }),
      });
      aoFechar();
      avisarMudanca();
      mostrarAviso(valor >= fatura.restante ? "Fatura paga" : "Pagamento parcial registrado");
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : "Não foi possível registrar o pagamento.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Folha
      aberta={aberta}
      titulo={`Pagar fatura de ${nomeDoMes(fatura.mes, "mes")}`}
      aoFechar={aoFechar}
      aoEnviar={pagar}
      rodape={
        <>
          <span className="espaco" />
          <button type="button" className="botao-secundario" onClick={aoFechar}>
            Cancelar
          </button>
          <button type="submit" className="botao-principal" disabled={enviando}>
            {enviando ? "Pagando..." : "Confirmar pagamento"}
          </button>
        </>
      }
    >
      <p className="subtitulo">
        O dinheiro sai da conta escolhida. A compra já contou como despesa quando foi feita, então o pagamento não conta de novo.
      </p>
      <div className="campo">
        <label htmlFor={`${id}-conta`}>Pagar com</label>
        <select id={`${id}-conta`} value={contaEscolhida} onChange={(e) => setContaId(e.target.value)}>
          {contas.map((conta) => (
            <option key={conta.id} value={conta.id}>
              {conta.nome}
            </option>
          ))}
        </select>
      </div>
      <div className="folha-linha">
        <div className="campo">
          <label htmlFor={`${id}-valor`}>Valor</label>
          <div className="campo-valor">
            <span aria-hidden="true">R$</span>
            <input id={`${id}-valor`} inputMode="decimal" value={valorTexto} onChange={(e) => setValorTexto(e.target.value)} />
          </div>
        </div>
        <div className="campo">
          <label htmlFor={`${id}-data`}>Data</label>
          <input id={`${id}-data`} type="date" value={data} onChange={(e) => setData(e.target.value)} />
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

function FolhaCartao({ aberta, cartao, aoFechar }: { aberta: boolean; cartao: Cartao | null; aoFechar: () => void }) {
  const { avisarMudanca, mostrarAviso } = useApp();
  const campoNome = useRef<HTMLInputElement>(null);
  const id = useId();
  const [nome, setNome] = useState(cartao?.nome ?? "");
  const [limiteTexto, setLimiteTexto] = useState(cartao ? valorParaEditar(cartao.limite) : "");
  const [fechamento, setFechamento] = useState(String(cartao?.dia_fechamento ?? ""));
  const [vencimento, setVencimento] = useState(String(cartao?.dia_vencimento ?? ""));
  const [cor, setCor] = useState(cartao?.cor ?? CORES[6]);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  const diaValido = (texto: string) => /^\d{1,2}$/.test(texto) && Number(texto) >= 1 && Number(texto) <= 28;

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const limite = lerValor(limiteTexto);
    if (!nome.trim()) return setErro("Dê um nome para o cartão.");
    if (limite === null || limite <= 0) return setErro("Digite o limite do cartão.");
    if (!diaValido(fechamento) || !diaValido(vencimento)) {
      return setErro("Os dias de fechamento e vencimento vão de 1 a 28.");
    }

    setEnviando(true);
    setErro("");
    try {
      const corpo = JSON.stringify({
        nome: nome.trim(),
        limite,
        dia_fechamento: Number(fechamento),
        dia_vencimento: Number(vencimento),
        cor,
      });
      if (cartao) await requisitar(`/cartoes/${cartao.id}`, { method: "PATCH", body: corpo });
      else await requisitar("/cartoes", { method: "POST", body: corpo });
      aoFechar();
      avisarMudanca();
      mostrarAviso(cartao ? "Cartão atualizado" : "Cartão adicionado");
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : "Não foi possível salvar.");
    } finally {
      setEnviando(false);
    }
  }

  async function excluir() {
    if (!cartao) return;
    try {
      await requisitar(`/cartoes/${cartao.id}`, { method: "DELETE" });
      aoFechar();
      avisarMudanca();
      mostrarAviso("Cartão excluído");
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : "Não foi possível excluir.");
    }
  }

  return (
    <Folha
      aberta={aberta}
      titulo={cartao ? "Editar cartão" : "Novo cartão"}
      aoFechar={aoFechar}
      aoEnviar={salvar}
      focarAoAbrir={cartao ? undefined : campoNome}
      rodape={
        <>
          {cartao && (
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
        <input ref={campoNome} id={`${id}-nome`} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={50} placeholder="Ex.: Cartão Nubank" />
      </div>
      <div className="campo">
        <label htmlFor={`${id}-limite`}>Limite</label>
        <div className="campo-valor">
          <span aria-hidden="true">R$</span>
          <input id={`${id}-limite`} inputMode="decimal" value={limiteTexto} onChange={(e) => setLimiteTexto(e.target.value)} placeholder="0,00" />
        </div>
      </div>
      <div className="folha-linha">
        <div className="campo">
          <label htmlFor={`${id}-fechamento`}>Dia do fechamento</label>
          <input id={`${id}-fechamento`} inputMode="numeric" value={fechamento} onChange={(e) => setFechamento(e.target.value)} placeholder="Ex.: 3" />
        </div>
        <div className="campo">
          <label htmlFor={`${id}-vencimento`}>Dia do vencimento</label>
          <input id={`${id}-vencimento`} inputMode="numeric" value={vencimento} onChange={(e) => setVencimento(e.target.value)} placeholder="Ex.: 10" />
        </div>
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
