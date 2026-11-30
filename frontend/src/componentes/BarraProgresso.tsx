import type { CSSProperties } from "react";

import { nivelDe, type Nivel } from "../utils/visual";

type Props = {
  /** 0 a 1 (pode passar de 1: a barra enche e a cor vira vermelha) */
  fracao: number;
  nivel?: Nivel;
  rotulo: string;
};

/** Barra de progresso cujo trilho é a mesma cor, mais apagada: dá para ler o estado pela barra inteira. */
export function BarraProgresso({ fracao, nivel = nivelDe(fracao), rotulo }: Props) {
  const preenchido = Math.max(0, Math.min(fracao, 1)) * 100;
  return (
    <div
      className={`progresso ${nivel}`}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(fracao * 100)}
      aria-label={rotulo}
    >
      <span style={{ "--preenchido": `${preenchido}%` } as CSSProperties} />
    </div>
  );
}
