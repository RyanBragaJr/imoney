import type { CSSProperties } from "react";
import { CreditCard, Landmark, Tag, type LucideIcon } from "lucide-react";

import type { TipoConta } from "../api/tipos";
import { ICONES_DE_CATEGORIA, ICONES_DE_CONTA } from "../utils/visual";

type Props = {
  cor: string;
  tamanho?: "p" | "m" | "g";
  className?: string;
};

/** Círculo com a cor bem suave atrás e o ícone na cor cheia. */
function Bolha({ cor, tamanho = "m", className = "", Desenho }: Props & { Desenho: LucideIcon }) {
  const px = tamanho === "p" ? 15 : tamanho === "g" ? 22 : 18;
  return (
    <span className={`bolha bolha-${tamanho} ${className}`} style={{ "--cor": cor } as CSSProperties} aria-hidden="true">
      <Desenho size={px} strokeWidth={2} />
    </span>
  );
}

export function IconeCategoria({ icone, ...resto }: Props & { icone: string }) {
  return <Bolha {...resto} Desenho={ICONES_DE_CATEGORIA[icone] ?? Tag} />;
}

export function IconeConta({ tipo, ...resto }: Props & { tipo: TipoConta }) {
  return <Bolha {...resto} Desenho={ICONES_DE_CONTA[tipo] ?? Landmark} />;
}

export function IconeCartao(props: Props) {
  return <Bolha {...props} Desenho={CreditCard} />;
}
