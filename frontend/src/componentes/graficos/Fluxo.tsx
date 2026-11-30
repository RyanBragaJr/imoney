import { useState, type CSSProperties } from "react";

import type { TotalDoMes } from "../../api/tipos";
import { useApp } from "../../app/useApp";
import { formatarCompacto, formatarDinheiro, nomeDoMes } from "../../utils/formatar";
import { caminhoSuave, escalaBonita } from "./curvas";

type Props = {
  meses: TotalDoMes[];
  mesSelecionado: string;
  aoSelecionar: (mes: string) => void;
};

const LARGURA = 600;
const ALTURA = 200;

const SERIES = [
  { chave: "receitas", nome: "Receitas", cor: "var(--serie-receita)" },
  { chave: "despesas", nome: "Despesas", cor: "var(--serie-despesa)" },
] as const;

/**
 * Receitas e despesas mês a mês em duas linhas (um eixo só, os dois em reais).
 * Uma linha vertical acompanha o mouse e mostra os valores do mês; clicar escolhe o mês.
 */
export function Fluxo({ meses, mesSelecionado, aoSelecionar }: Props) {
  const { oculto } = useApp();
  const [ativo, setAtivo] = useState<number | null>(null);
  const n = meses.length;
  const maximo = Math.max(...meses.flatMap((m) => [m.receitas, m.despesas]), 0);
  const { topo, marcas } = escalaBonita(maximo);

  // Cada mês ocupa uma faixa igual; o ponto fica no meio da faixa (alinhado com o rótulo de baixo)
  const xDe = (i: number) => ((i + 0.5) / n) * LARGURA;
  const yDe = (valor: number) => ALTURA - (valor / topo) * ALTURA;
  const mesAtivo = ativo !== null ? meses[ativo] : null;
  const dinheiro = (valor: number) => (oculto ? "R$ ••••" : formatarDinheiro(valor));

  return (
    <div className="fluxo" style={{ "--n": n } as CSSProperties}>
      <div className="eixo-y" aria-hidden="true">
        <span className="medida">{oculto ? "•••" : formatarCompacto(topo)}</span>
        {marcas.map((marca) => (
          <span key={marca} style={{ "--pos": `${(marca / topo) * 100}%` } as CSSProperties}>
            {oculto ? "•••" : formatarCompacto(marca)}
          </span>
        ))}
      </div>

      <div className="plot" onPointerLeave={() => setAtivo(null)}>
        {marcas.slice(1).map((marca) => (
          <span key={marca} className="linha-grade" style={{ "--pos": `${(marca / topo) * 100}%` } as CSSProperties} />
        ))}

        <svg viewBox={`0 0 ${LARGURA} ${ALTURA}`} preserveAspectRatio="none" aria-hidden="true">
          {SERIES.map((serie) => {
            const pontos = meses.map((m, i) => ({ x: xDe(i), y: yDe(m[serie.chave]) }));
            const linha = caminhoSuave(pontos);
            return (
              <g key={serie.chave}>
                <path
                  d={`${linha} L${xDe(n - 1)},${ALTURA} L${xDe(0)},${ALTURA} Z`}
                  fill={serie.cor}
                  opacity="0.1"
                />
                <path
                  d={linha}
                  fill="none"
                  stroke={serie.cor}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </svg>

        {/* Linha vertical e os pontos do mês em destaque */}
        {mesAtivo && ativo !== null && (
          <>
            <span className="mira" style={{ "--x": `${((ativo + 0.5) / n) * 100}%` } as CSSProperties} />
            {SERIES.map((serie) => (
              <span
                key={serie.chave}
                className="ponto-ativo"
                style={
                  {
                    "--x": `${((ativo + 0.5) / n) * 100}%`,
                    "--y": `${(mesAtivo[serie.chave] / topo) * 100}%`,
                    "--cor": serie.cor,
                  } as CSSProperties
                }
              />
            ))}
          </>
        )}

        {/* Faixas invisíveis: o mês inteiro é a área de toque */}
        <div className="faixas">
          {meses.map((mes, indice) => (
            <button
              key={mes.mes}
              type="button"
              className={`faixa ${mes.mes === mesSelecionado ? "selecionada" : ""}`}
              onPointerEnter={() => setAtivo(indice)}
              onFocus={() => setAtivo(indice)}
              onBlur={() => setAtivo(null)}
              onClick={() => aoSelecionar(mes.mes)}
              aria-pressed={mes.mes === mesSelecionado}
              aria-label={`${nomeDoMes(mes.mes)}: receitas ${dinheiro(mes.receitas)}, despesas ${dinheiro(mes.despesas)}. Ver este mês`}
            />
          ))}
        </div>

        {mesAtivo && ativo !== null && (
          <div
            className="dica-grafico"
            role="presentation"
            style={
              (ativo < n / 2
                ? { left: `calc(${((ativo + 1) / n) * 100}% + 4px)` }
                : { right: `calc(${((n - ativo) / n) * 100}% + 4px)` }) as CSSProperties
            }
          >
            <strong className="dica-titulo">{nomeDoMes(mesAtivo.mes)}</strong>
            {SERIES.map((serie) => (
              <span key={serie.chave} className="dica-linha">
                <i style={{ background: serie.cor }} />
                <b>{dinheiro(mesAtivo[serie.chave])}</b>
                <span>{serie.nome}</span>
              </span>
            ))}
            <span className="dica-linha dica-saldo">
              <i />
              <b>{dinheiro(mesAtivo.saldo)}</b>
              <span>Saldo</span>
            </span>
          </div>
        )}
      </div>

      <div className="eixo-x" aria-hidden="true">
        {meses.map((mes) => (
          <span key={mes.mes} className={mes.mes === mesSelecionado ? "selecionado" : ""}>
            {nomeDoMes(mes.mes, "curto")}
          </span>
        ))}
      </div>
    </div>
  );
}
