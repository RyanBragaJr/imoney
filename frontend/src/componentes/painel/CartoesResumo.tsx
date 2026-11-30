import type { CSSProperties } from "react";

import type { Resumo, TotalDoMes } from "../../api/tipos";
import { formatarDinheiro, formatarPorcentagem, nomeDoMes, somarMeses } from "../../utils/formatar";

type Props = {
  resumo: Resumo;
  evolucao: TotalDoMes[];
};

function Seta({ sobe }: { sobe: boolean }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      <path
        d={sobe ? "M5 9V1M1.5 4.5L5 1l3.5 3.5" : "M5 1v8M1.5 5.5L5 9l3.5-3.5"}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Variação contra o mês anterior. A cor diz se a mudança foi boa ou ruim, a seta diz a direção. */
function Variacao({
  atual,
  anterior,
  mesAnterior,
  subirEhBom,
}: {
  atual: number;
  anterior: number | undefined;
  mesAnterior: string;
  subirEhBom: boolean;
}) {
  const nome = nomeDoMes(mesAnterior, "mes");
  if (anterior === undefined || anterior === 0) {
    return <span className="variacao neutra">Sem dados de {nome} para comparar</span>;
  }
  const fracao = (atual - anterior) / Math.abs(anterior);
  if (Math.abs(fracao) < 0.005) return <span className="variacao neutra">Igual a {nome}</span>;

  const subiu = fracao > 0;
  const bom = subiu === subirEhBom;
  return (
    <span className={`variacao ${bom ? "boa" : "ruim"}`}>
      <Seta sobe={subiu} />
      {formatarPorcentagem(Math.abs(fracao))} {subiu ? "acima" : "abaixo"} de {nome}
    </span>
  );
}

/** Medidor "quanto do que entrou já saiu": verde até 70%, amarelo até 100%, vermelho acima. */
function Medidor({ receitas, despesas }: { receitas: number; despesas: number }) {
  if (receitas === 0 && despesas === 0) return null;

  const proporcao = receitas > 0 ? despesas / receitas : Infinity;
  const nivel = proporcao < 0.7 ? "bom" : proporcao <= 1 ? "atencao" : "critico";
  const texto =
    receitas === 0
      ? "Só saídas neste mês, nenhuma entrada ainda"
      : proporcao > 1
        ? `Gastou ${formatarPorcentagem(proporcao)} do que recebeu: saiu mais do que entrou`
        : `Gastou ${formatarPorcentagem(proporcao)} do que recebeu`;

  return (
    <div className={`medidor ${nivel}`}>
      <div
        className="medidor-trilho"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(Math.min(proporcao, 1) * 100)}
        aria-label="Despesas em relação às receitas"
      >
        <span style={{ "--preenchido": `${Math.min(proporcao, 1) * 100}%` } as CSSProperties} />
      </div>
      <p>{texto}</p>
    </div>
  );
}

export function CartoesResumo({ resumo, evolucao }: Props) {
  const mesAnterior = somarMeses(resumo.mes, -1);
  const registroAnterior = evolucao.find((m) => m.mes === mesAnterior);
  // Um mês sem nenhuma movimentação não serve de comparação (seria "X a mais que nada")
  const anterior =
    registroAnterior && (registroAnterior.receitas > 0 || registroAnterior.despesas > 0) ? registroAnterior : undefined;
  const nomeMes = nomeDoMes(resumo.mes, "mes");
  const diferencaSaldo = anterior ? resumo.saldo - anterior.saldo : undefined;

  return (
    <section className="resumo-grade" aria-label={`Resumo de ${nomeDoMes(resumo.mes)}`}>
      <article className="cartao cartao-heroi">
        <h2 className="rotulo-cartao">Saldo de {nomeMes}</h2>
        <p className="valor-heroi">{formatarDinheiro(resumo.saldo)}</p>
        {diferencaSaldo !== undefined && Math.abs(diferencaSaldo) >= 0.01 ? (
          <span className={`variacao ${diferencaSaldo > 0 ? "boa" : "ruim"}`}>
            <Seta sobe={diferencaSaldo > 0} />
            {formatarDinheiro(Math.abs(diferencaSaldo))} {diferencaSaldo > 0 ? "a mais" : "a menos"} que em{" "}
            {nomeDoMes(mesAnterior, "mes")}
          </span>
        ) : (
          <span className="variacao neutra">
            {resumo.quantidade_transacoes} {resumo.quantidade_transacoes === 1 ? "transação" : "transações"} no mês
          </span>
        )}
        <Medidor receitas={resumo.receitas} despesas={resumo.despesas} />
      </article>

      <article className="cartao">
        <h2 className="rotulo-cartao">
          <span className="marcador receita" aria-hidden="true" />
          Receitas
        </h2>
        <p className="valor-cartao">{formatarDinheiro(resumo.receitas)}</p>
        <Variacao atual={resumo.receitas} anterior={anterior?.receitas} mesAnterior={mesAnterior} subirEhBom />
      </article>

      <article className="cartao">
        <h2 className="rotulo-cartao">
          <span className="marcador despesa" aria-hidden="true" />
          Despesas
        </h2>
        <p className="valor-cartao">{formatarDinheiro(resumo.despesas)}</p>
        <Variacao atual={resumo.despesas} anterior={anterior?.despesas} mesAnterior={mesAnterior} subirEhBom={false} />
      </article>

      <article className="cartao">
        <h2 className="rotulo-cartao">Saldo total</h2>
        <p className="valor-cartao">{formatarDinheiro(resumo.saldo_acumulado)}</p>
        <span className="nota-cartao">Tudo o que entrou menos tudo o que saiu</span>
      </article>
    </section>
  );
}
