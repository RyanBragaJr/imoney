export type Atalho = "nova" | "busca";

/** N abre uma transação nova e / vai para a busca. Não vale enquanto a pessoa digita nem com uma folha aberta. */
export function atalhoDe(evento: KeyboardEvent): Atalho | null {
  if (evento.ctrlKey || evento.metaKey || evento.altKey || evento.isComposing) return null;
  if (evento.target instanceof Element && evento.target.closest("input, textarea, select")) return null;
  if (document.querySelector("dialog[open]")) return null;
  if (evento.key === "n" || evento.key === "N") return "nova";
  if (evento.key === "/") return "busca";
  return null;
}
