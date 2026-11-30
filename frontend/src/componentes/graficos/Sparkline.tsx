import { caminhoSuave } from "./curvas";

type Props = {
  valores: number[];
  /** Cor da série, em CSS (ex.: "var(--serie-receita)") */
  cor: string;
};

const LARGURA = 100;
const ALTURA = 32;

/** Mini-gráfico de tendência dentro de um cartão: só a forma, sem eixos. */
export function Sparkline({ valores, cor }: Props) {
  if (valores.length < 2) return null;
  const maximo = Math.max(...valores, 1);
  const pontos = valores.map((valor, i) => ({
    x: (i / (valores.length - 1)) * LARGURA,
    // 2 unidades de folga em cima e embaixo para a linha não encostar na borda
    y: ALTURA - 2 - (valor / maximo) * (ALTURA - 4),
  }));
  const linha = caminhoSuave(pontos);

  return (
    <svg className="sparkline" viewBox={`0 0 ${LARGURA} ${ALTURA}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={`${linha} L${LARGURA},${ALTURA} L0,${ALTURA} Z`} fill={cor} opacity="0.12" />
      <path d={linha} fill="none" stroke={cor} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
    </svg>
  );
}
