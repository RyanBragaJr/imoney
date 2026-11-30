import { useId, type CSSProperties } from "react";
import { Check } from "lucide-react";

import { CORES } from "../utils/visual";

type Props = {
  valor: string;
  aoMudar: (cor: string) => void;
};

/** Bolinhas de cor para escolher a cor de uma conta ou cartão. */
export function SeletorCor({ valor, aoMudar }: Props) {
  const id = useId();
  return (
    <fieldset className="campo">
      <legend>Cor</legend>
      <div className="cores">
        {CORES.map((cor) => (
          <label key={cor} className="cor-opcao" style={{ "--cor": cor } as CSSProperties}>
            <input type="radio" name={`${id}-cor`} value={cor} checked={valor === cor} onChange={() => aoMudar(cor)} />
            <span className="sr-only">{cor}</span>
            {valor === cor && <Check size={14} strokeWidth={3} aria-hidden="true" />}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
