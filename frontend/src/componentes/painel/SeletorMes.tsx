import { mesAtual, nomeDoMes, somarMeses } from "../../utils/formatar";

type Props = {
  mes: string;
  aoMudar: (mes: string) => void;
};

/** "‹ novembro de 2026 ›": escolhe o mês que todo o painel mostra. */
export function SeletorMes({ mes, aoMudar }: Props) {
  const atual = mesAtual();

  return (
    <div className="seletor-mes-linha">
      <div className="seletor-mes" role="group" aria-label="Mês exibido">
        <button type="button" className="seta-mes" onClick={() => aoMudar(somarMeses(mes, -1))} aria-label="Mês anterior">
          <svg width="8" height="12" viewBox="0 0 8 12" aria-hidden="true">
            <path d="M6.5 1L1.5 6l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span className="rotulo-mes" aria-live="polite">
          {nomeDoMes(mes)}
        </span>
        <button type="button" className="seta-mes" onClick={() => aoMudar(somarMeses(mes, 1))} aria-label="Próximo mês">
          <svg width="8" height="12" viewBox="0 0 8 12" aria-hidden="true">
            <path d="M1.5 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      {mes !== atual && (
        <button type="button" className="botao-texto" onClick={() => aoMudar(atual)}>
          Voltar para o mês atual
        </button>
      )}
    </div>
  );
}
