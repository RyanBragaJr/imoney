import { useId, useState } from "react";

type Props = {
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  autoComplete: "current-password" | "new-password";
  dica?: string;
};

/** Campo de senha com o botão "Mostrar", para a pessoa conferir o que digitou. */
export function CampoSenha({ rotulo, valor, aoMudar, autoComplete, dica }: Props) {
  const id = useId();
  const [visivel, setVisivel] = useState(false);

  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <div className="campo-senha">
        <input
          id={id}
          type={visivel ? "text" : "password"}
          value={valor}
          onChange={(evento) => aoMudar(evento.target.value)}
          autoComplete={autoComplete}
          required
          aria-describedby={dica ? `${id}-dica` : undefined}
        />
        <button type="button" className="botao-texto" onClick={() => setVisivel((v) => !v)} aria-pressed={visivel}>
          {visivel ? "Ocultar" : "Mostrar"}
        </button>
      </div>
      {dica && (
        <small id={`${id}-dica`} className="campo-dica">
          {dica}
        </small>
      )}
    </div>
  );
}
