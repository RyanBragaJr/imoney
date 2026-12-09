import { useState, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, CalendarClock, ChevronRight, CreditCard, Target } from "lucide-react";
import { Link } from "react-router";

import type { Cartao, Conta, ContasPendentes, Meta, Resumo, TotalDoMes, TotalPorCategoria, Transacao } from "../../api/tipos";
import { useApp } from "../../app/useApp";
import { formatarDinheiro, formatarPorcentagem, nomeDoMes, somarMeses } from "../../utils/formatar";
import { NOMES_TIPO_CONTA, nivelDe } from "../../utils/visual";
import { BarraProgresso } from "../BarraProgresso";
import { Fluxo } from "../graficos/Fluxo";
import { Rosca } from "../graficos/Rosca";
import { Sparkline } from "../graficos/Sparkline";
import { IconeCartao, IconeCategoria, IconeConta } from "../Icone";
import { EtiquetaFatura, ListaTransacoes } from "../ListaTransacoes";
import { Valor } from "../Valor";

/** Cabeçalho de um bloco: título, uma linha de apoio e um atalho opcional à direita. */
function Cabecalho({ titulo, apoio, atalho }: { titulo: string; apoio?: ReactNode; atalho?: { para: string; texto: string } }) {
  return (
    <header className="bloco-topo">
      <div>
        <h2>{titulo}</h2>
        {apoio && <p>{apoio}</p>}
      </div>
      {atalho && (
        <Link to={atalho.para} className="link-atalho">
          {atalho.texto}
          <ChevronRight size={15} />
        </Link>
      )}
    </header>
  );
}

// ------------------------------------------------------------------ saldo geral + atalhos
export function BlocoSaldo({ resumo, contas, cartoes }: { resumo: Resumo; contas: Conta[]; cartoes: Cartao[] }) {
  const { abrirTransacao, somenteLeitura } = useApp();
  const quantas = contas.length;

  return (
    <article className="cartao cartao-saldo">
      <p className="rotulo-cartao">Saldo geral</p>
      <Valor valor={resumo.saldo_acumulado} className="valor-heroi" />
      <p className="nota-cartao">
        Somando {quantas} {quantas === 1 ? "conta" : "contas"}. Compras no cartão entram quando a fatura é paga.
      </p>
      <div className="acoes-rapidas">
        {!somenteLeitura && (
          <button type="button" className="acao-rapida receita" onClick={() => abrirTransacao({ tipo: "receita" })}>
            <span className="acao-icone">
              <ArrowUpRight size={18} />
            </span>
            Receita
          </button>
        )}
        {!somenteLeitura && (
          <button type="button" className="acao-rapida despesa" onClick={() => abrirTransacao({ tipo: "despesa" })}>
            <span className="acao-icone">
              <ArrowDownRight size={18} />
            </span>
            Despesa
          </button>
        )}
        {cartoes.length > 0 && !somenteLeitura && (
          <button
            type="button"
            className="acao-rapida cartao"
            onClick={() => abrirTransacao({ tipo: "despesa", cartaoId: cartoes[0].id })}
          >
            <span className="acao-icone">
              <CreditCard size={18} />
            </span>
            No cartão
          </button>
        )}
        <Link to="/metas" className="acao-rapida meta">
          <span className="acao-icone">
            <Target size={18} />
          </span>
          Metas
        </Link>
      </div>
    </article>
  );
}

// ------------------------------------------------------------------ cartões de número com mini-gráfico
function Variacao({ atual, anterior, mesAnterior, subirEhBom }: { atual: number; anterior?: number; mesAnterior: string; subirEhBom: boolean }) {
  const nome = nomeDoMes(mesAnterior, "mes");
  if (anterior === undefined || anterior === 0) return <span className="variacao neutra">Sem {nome} para comparar</span>;
  const fracao = (atual - anterior) / Math.abs(anterior);
  if (Math.abs(fracao) < 0.005) return <span className="variacao neutra">Igual a {nome}</span>;
  const subiu = fracao > 0;
  const Seta = subiu ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`variacao ${subiu === subirEhBom ? "boa" : "ruim"}`}>
      <Seta size={14} />
      {formatarPorcentagem(Math.abs(fracao))} {subiu ? "acima" : "abaixo"} de {nome}
    </span>
  );
}

export function Estatisticas({ resumo, evolucao }: { resumo: Resumo; evolucao: TotalDoMes[] }) {
  const mesAnterior = somarMeses(resumo.mes, -1);
  const registro = evolucao.find((m) => m.mes === mesAnterior);
  // Um mês sem movimento não serve de comparação
  const anterior = registro && (registro.receitas > 0 || registro.despesas > 0) ? registro : undefined;
  const nomeMes = nomeDoMes(resumo.mes, "mes");
  const proporcao = resumo.receitas > 0 ? resumo.despesas / resumo.receitas : resumo.despesas > 0 ? Infinity : null;

  return (
    <>
      <article className="cartao estatistica">
        <p className="rotulo-cartao">
          <span className="marcador receita" aria-hidden="true" />
          Receitas de {nomeMes}
        </p>
        <Valor valor={resumo.receitas} className="valor-cartao" />
        <Variacao atual={resumo.receitas} anterior={anterior?.receitas} mesAnterior={mesAnterior} subirEhBom />
        <Sparkline valores={evolucao.map((m) => m.receitas)} cor="var(--serie-receita)" />
      </article>

      <article className="cartao estatistica">
        <p className="rotulo-cartao">
          <span className="marcador despesa" aria-hidden="true" />
          Despesas de {nomeMes}
        </p>
        <Valor valor={resumo.despesas} className="valor-cartao" />
        <Variacao atual={resumo.despesas} anterior={anterior?.despesas} mesAnterior={mesAnterior} subirEhBom={false} />
        <Sparkline valores={evolucao.map((m) => m.despesas)} cor="var(--serie-despesa)" />
      </article>

      <article className="cartao estatistica">
        <p className="rotulo-cartao">Saldo de {nomeMes}</p>
        <Valor valor={resumo.saldo} className="valor-cartao" />
        {proporcao !== null ? (
          <div className="medidor-mes">
            <BarraProgresso
              fracao={proporcao === Infinity ? 1 : proporcao}
              nivel={proporcao < 0.7 ? "bom" : proporcao <= 1 ? "atencao" : "critico"}
              rotulo="Despesas em relação às receitas"
            />
            <span className="nota-cartao">
              {proporcao === Infinity
                ? "Só saídas, nenhuma entrada ainda"
                : `Gastou ${formatarPorcentagem(proporcao)} do que recebeu`}
            </span>
          </div>
        ) : (
          <span className="nota-cartao">Nenhum lançamento neste mês</span>
        )}
      </article>
    </>
  );
}

// ------------------------------------------------------------------ rosca de despesas por categoria
const MAXIMO_DE_FATIAS = 6;

export function BlocoCategorias({ itens, mes }: { itens: TotalPorCategoria[]; mes: string }) {
  const { oculto } = useApp();
  const [ativa, setAtiva] = useState<number | null>(null);
  const total = itens.reduce((soma, item) => soma + item.total, 0);

  // Mais de 6 fatias vira ruído: as menores se juntam em "Outras"
  const principais = itens.length > MAXIMO_DE_FATIAS ? itens.slice(0, MAXIMO_DE_FATIAS - 1) : itens;
  const resto = itens.slice(principais.length);
  const linhas = [
    ...principais.map((item) => ({ ...item, chave: String(item.categoria_id), link: true })),
    ...(resto.length
      ? [
          {
            categoria_id: 0,
            chave: "outras",
            nome: `Outras (${resto.length})`,
            cor: "#5c5c5c",
            icone: "etiqueta",
            total: resto.reduce((s, r) => s + r.total, 0),
            percentual: resto.reduce((s, r) => s + r.percentual, 0),
            link: false,
          },
        ]
      : []),
  ];
  const destaque = ativa !== null ? linhas[ativa] : null;
  const porcentagem = (valor: number) => `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

  return (
    <article className="cartao bloco">
      <Cabecalho titulo="Despesas por categoria" apoio={`Para onde foi o dinheiro em ${nomeDoMes(mes, "mes")}`} />
      {total > 0 ? (
        <div className="categorias-corpo">
          <Rosca
            fatias={linhas.map((l) => ({ chave: l.chave, valor: l.total, cor: l.cor, nome: l.nome }))}
            ativa={ativa}
            aoAtivar={setAtiva}
            rotulo={`Despesas de ${nomeDoMes(mes)} por categoria`}
            centro={
              <>
                <span className="rosca-rotulo">{destaque ? destaque.nome : "Total"}</span>
                <strong>{oculto ? "R$ ••••" : formatarDinheiro(destaque ? destaque.total : total)}</strong>
                {destaque && <span className="rosca-rotulo">{porcentagem(destaque.percentual)}</span>}
              </>
            }
          />
          <ul className="legenda-categorias" onPointerLeave={() => setAtiva(null)}>
            {linhas.map((linha, indice) => {
              const conteudo = (
                <>
                  <IconeCategoria icone={linha.icone} cor={linha.cor} tamanho="p" />
                  <span className="legenda-nome">{linha.nome}</span>
                  <Valor valor={linha.total} className="legenda-valor" />
                  <span className="legenda-fatia">{porcentagem(linha.percentual)}</span>
                </>
              );
              return (
                <li key={linha.chave} onPointerEnter={() => setAtiva(indice)} className={ativa === indice ? "ativa" : ""}>
                  {linha.link ? (
                    <Link
                      to={`/transacoes?mes=${mes}&tipo=despesa&categoria=${linha.categoria_id}`}
                      className="legenda-linha"
                      onFocus={() => setAtiva(indice)}
                      onBlur={() => setAtiva(null)}
                    >
                      {conteudo}
                    </Link>
                  ) : (
                    <div className="legenda-linha">{conteudo}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="vazio-bloco">Nenhuma despesa em {nomeDoMes(mes, "mes")}.</p>
      )}
    </article>
  );
}

// ------------------------------------------------------------------ fluxo de caixa
export function BlocoFluxo({ evolucao, mes, aoSelecionar }: { evolucao: TotalDoMes[]; mes: string; aoSelecionar: (mes: string) => void }) {
  return (
    <article className="cartao bloco">
      <header className="bloco-topo">
        <div>
          <h2>Fluxo de caixa</h2>
          <p>Últimos {evolucao.length} meses. Clique num mês para vê-lo.</p>
        </div>
        <div className="legenda" aria-hidden="true">
          <span>
            <i style={{ background: "var(--serie-receita)" }} />
            Receitas
          </span>
          <span>
            <i style={{ background: "var(--serie-despesa)" }} />
            Despesas
          </span>
        </div>
      </header>
      <Fluxo meses={evolucao} mesSelecionado={mes} aoSelecionar={aoSelecionar} />
      <TabelaFluxo meses={evolucao} />
    </article>
  );
}

function TabelaFluxo({ meses }: { meses: TotalDoMes[] }) {
  return (
    <details className="tabela-dados">
      <summary>Ver como tabela</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">Mês</th>
            <th scope="col">Receitas</th>
            <th scope="col">Despesas</th>
            <th scope="col">Saldo</th>
          </tr>
        </thead>
        <tbody>
          {meses.map((m) => (
            <tr key={m.mes}>
              <td>{nomeDoMes(m.mes)}</td>
              <td>
                <Valor valor={m.receitas} />
              </td>
              <td>
                <Valor valor={m.despesas} />
              </td>
              <td>
                <Valor valor={m.saldo} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

// ------------------------------------------------------------------ contas a pagar e receber
/** Faixa no topo do painel, só quando há algo em aberto: o que venceu e o que vence nos próximos dias. */
export function AvisoPendentes({ pendentes }: { pendentes: ContasPendentes }) {
  const { a_pagar, a_receber } = pendentes;
  if (a_pagar.total === 0 && a_receber.total === 0) return null;
  const vencidas = a_pagar.quantidade_vencida + a_receber.quantidade_vencida;
  return (
    <Link to="/pendentes" className={`cartao aviso-pendentes ${vencidas > 0 ? "critico" : ""}`}>
      <CalendarClock size={20} aria-hidden="true" />
      <span className="linha-texto">
        <span className="linha-titulo">
          {vencidas > 0 ? `${vencidas} ${vencidas === 1 ? "conta vencida" : "contas vencidas"}` : "Contas em aberto"}
        </span>
        <span className="linha-detalhe">
          A pagar <Valor valor={a_pagar.total} /> · a receber <Valor valor={a_receber.total} /> · nos próximos 7 dias{" "}
          <Valor valor={a_pagar.proximos_7_dias} /> a pagar
        </span>
      </span>
      <ChevronRight size={16} className="linha-seta" aria-hidden="true" />
    </Link>
  );
}

// ------------------------------------------------------------------ contas
export function BlocoContas({ contas }: { contas: Conta[] }) {
  return (
    <article className="cartao bloco">
      <Cabecalho titulo="Minhas contas" atalho={{ para: "/contas", texto: "Gerenciar" }} />
      <ul className="lista-simples">
        {contas.map((conta) => (
          <li key={conta.id}>
            <IconeConta tipo={conta.tipo} cor={conta.cor} />
            <span className="linha-texto">
              <span className="linha-titulo">{conta.nome}</span>
              <span className="linha-detalhe">{NOMES_TIPO_CONTA[conta.tipo]}</span>
            </span>
            <Valor valor={conta.saldo_atual} className="linha-valor" />
          </li>
        ))}
      </ul>
    </article>
  );
}

// ------------------------------------------------------------------ cartões
export function BlocoCartoes({ cartoes }: { cartoes: Cartao[] }) {
  return (
    <article className="cartao bloco">
      <Cabecalho titulo="Cartões de crédito" atalho={{ para: "/cartoes", texto: "Ver faturas" }} />
      {cartoes.length === 0 ? (
        <p className="vazio-bloco">
          Nenhum cartão ainda. <Link to="/cartoes">Adicionar cartão</Link>
        </p>
      ) : (
        <ul className="lista-cartoes">
          {cartoes.map((cartao) => {
            // Se tem fatura fechada esperando pagamento, ela é a mais importante de mostrar
            const fatura = cartao.fatura_fechada ?? cartao.fatura_atual;
            return (
              <li key={cartao.id}>
                <div className="cartao-linha">
                  <IconeCartao cor={cartao.cor} />
                  <span className="linha-texto">
                    <span className="linha-titulo">{cartao.nome}</span>
                    <span className="linha-detalhe">
                      Vence {fatura.vencimento.slice(8, 10)}/{fatura.vencimento.slice(5, 7)}
                    </span>
                  </span>
                  <span className="cartao-fatura">
                    <Valor valor={fatura.restante || fatura.total} className="linha-valor" />
                    <EtiquetaFatura status={fatura.status} />
                  </span>
                </div>
                <BarraProgresso
                  fracao={cartao.limite > 0 ? cartao.limite_usado / cartao.limite : 0}
                  rotulo={`Limite usado do ${cartao.nome}`}
                />
                <span className="nota-cartao">
                  <Valor valor={cartao.disponivel} /> disponível de <Valor valor={cartao.limite} />
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

// ------------------------------------------------------------------ metas
export function BlocoMetas({ metas, mes }: { metas: Meta[]; mes: string }) {
  return (
    <article className="cartao bloco">
      <Cabecalho titulo={`Metas de ${nomeDoMes(mes, "mes")}`} atalho={{ para: "/metas", texto: "Ver metas" }} />
      {metas.length === 0 ? (
        <p className="vazio-bloco">
          Defina um limite por categoria. <Link to="/metas">Criar meta</Link>
        </p>
      ) : (
        <ul className="lista-metas">
          {metas.slice(0, 4).map((meta) => {
            const fracao = meta.limite_mensal > 0 ? meta.gasto / meta.limite_mensal : 0;
            const nivel = nivelDe(fracao);
            return (
              <li key={meta.id}>
                <div className="meta-linha">
                  <IconeCategoria icone={meta.categoria.icone} cor={meta.categoria.cor} tamanho="p" />
                  <span className="linha-titulo">{meta.categoria.nome}</span>
                  <span className={`meta-percentual ${nivel}`}>{Math.round(meta.percentual)}%</span>
                </div>
                <BarraProgresso fracao={fracao} nivel={nivel} rotulo={`Meta de ${meta.categoria.nome}`} />
                <span className="nota-cartao">
                  <Valor valor={meta.gasto} /> de <Valor valor={meta.limite_mensal} />
                  {meta.restante < 0 && (
                    <>
                      {" "}
                      · passou <Valor valor={-meta.restante} />
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

// ------------------------------------------------------------------ últimas transações
export function BlocoUltimas({ transacoes, total, mes }: { transacoes: Transacao[]; total: number; mes: string }) {
  return (
    <article className="cartao bloco">
      <Cabecalho
        titulo="Últimas transações"
        apoio={`${total} ${total === 1 ? "lançamento" : "lançamentos"} em ${nomeDoMes(mes, "mes")}`}
        atalho={total > 0 ? { para: `/transacoes?mes=${mes}`, texto: "Ver todas" } : undefined}
      />
      {transacoes.length > 0 ? (
        <ListaTransacoes transacoes={transacoes} comData />
      ) : (
        <p className="vazio-bloco">Nada lançado neste mês ainda.</p>
      )}
    </article>
  );
}
