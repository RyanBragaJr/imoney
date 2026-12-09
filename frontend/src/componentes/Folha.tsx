import { useEffect, useId, useRef, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";

type Props = {
  aberta: boolean;
  titulo: string;
  aoFechar: () => void;
  aoEnviar: (evento: FormEvent) => void;
  children: ReactNode;
  /** Botões de baixo (Excluir, Cancelar, Salvar...) */
  rodape: ReactNode;
  /** Elemento que recebe o foco ao abrir (ex.: o primeiro campo de um cadastro novo) */
  focarAoAbrir?: React.RefObject<HTMLElement | null>;
  /** Para quem só pode ver: os campos ficam travados e o rodapé vira só "Fechar" */
  somenteLeitura?: boolean;
};

/**
 * Janela usada por todos os formulários do app. É um <dialog> nativo, que já cuida do foco,
 * do Esc e da camada escura; no computador abre no centro e no celular sobe de baixo.
 */
export function Folha({ aberta, titulo, aoFechar, aoEnviar, children, rodape, focarAoAbrir, somenteLeitura = false }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const cliqueComecouNoFundo = useRef(false);
  const id = useId();

  useEffect(() => {
    const elemento = dialogo.current;
    if (!elemento) return;
    if (aberta && !elemento.open) {
      elemento.showModal();
      focarAoAbrir?.current?.focus();
    }
    if (!aberta && elemento.open) elemento.close();
  }, [aberta, focarAoAbrir]);

  return (
    <dialog
      ref={dialogo}
      className="folha"
      aria-labelledby={`${id}-titulo`}
      onClose={aoFechar}
      // Clicar no fundo escuro fecha; arrastar de dentro para fora (selecionando texto) não
      onPointerDown={(e) => {
        cliqueComecouNoFundo.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (cliqueComecouNoFundo.current && e.target === e.currentTarget) aoFechar();
      }}
    >
      <form className="folha-conteudo" onSubmit={aoEnviar} noValidate>
        <div className="folha-topo">
          <h2 id={`${id}-titulo`}>{titulo}</h2>
          <button type="button" className="botao-fechar" onClick={aoFechar} aria-label="Fechar">
            <X size={16} strokeWidth={2.2} />
          </button>
        </div>
        {somenteLeitura ? (
          <fieldset className="folha-leitura" disabled>
            {children}
          </fieldset>
        ) : (
          children
        )}
        <div className="folha-rodape">
          {somenteLeitura ? (
            <>
              <span className="campo-dica">Você tem acesso só de leitura neste espaço.</span>
              <span className="espaco" />
              <button type="button" className="botao-secundario" onClick={aoFechar}>
                Fechar
              </button>
            </>
          ) : (
            rodape
          )}
        </div>
      </form>
    </dialog>
  );
}
