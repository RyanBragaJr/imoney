import { useEffect } from "react";

export type DadosAviso = {
  id: number;
  mensagem: string;
  acao?: { rotulo: string; executar: () => void };
};

type Props = {
  aviso: DadosAviso;
  aoSumir: () => void;
};

const TEMPO_NA_TELA = 5000;

/** Aviso rápido no rodapé ("Transação adicionada"), com uma ação opcional como "Desfazer". */
export function Aviso({ aviso, aoSumir }: Props) {
  useEffect(() => {
    const espera = setTimeout(aoSumir, TEMPO_NA_TELA);
    return () => clearTimeout(espera);
  }, [aviso.id, aoSumir]);

  return (
    <div className={`aviso ${aviso.acao ? "" : "aviso-sem-acao"}`} role="status" aria-live="polite">
      <span>{aviso.mensagem}</span>
      {aviso.acao && (
        <button
          type="button"
          className="botao-texto"
          onClick={() => {
            aviso.acao?.executar();
            aoSumir();
          }}
        >
          {aviso.acao.rotulo}
        </button>
      )}
    </div>
  );
}
