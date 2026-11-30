import { useApp } from "../app/useApp";
import { formatarDinheiro } from "../utils/formatar";

type Props = {
  valor: number;
  /** "+" ou "−" na frente (ex.: receitas e despesas numa lista) */
  sinal?: "+" | "−";
  className?: string;
};

/** Um valor em reais que respeita o "olhinho": com ele ligado, aparece tapado. */
export function Valor({ valor, sinal, className }: Props) {
  const { oculto } = useApp();
  const texto = oculto ? "R$ ••••" : formatarDinheiro(valor);
  return (
    <span className={className} aria-label={oculto ? "Valor oculto" : undefined}>
      {sinal && !oculto ? `${sinal} ` : ""}
      {texto}
    </span>
  );
}
