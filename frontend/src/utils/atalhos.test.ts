import { afterEach, describe, expect, it } from "vitest";

import { atalhoDe, type Atalho } from "./atalhos";

function teclar(key: string, alvo: Element = document.body, extra: KeyboardEventInit = {}): Atalho | null {
  const resultados: (Atalho | null)[] = [];
  const ouvir = (evento: KeyboardEvent) => resultados.push(atalhoDe(evento));
  document.addEventListener("keydown", ouvir);
  alvo.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...extra }));
  document.removeEventListener("keydown", ouvir);
  return resultados[0];
}

describe("atalhoDe", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("N abre uma transação e / vai para a busca", () => {
    expect(teclar("n")).toBe("nova");
    expect(teclar("N")).toBe("nova");
    expect(teclar("/")).toBe("busca");
    expect(teclar("x")).toBeNull();
  });

  it("não atrapalha quem está digitando", () => {
    const campo = document.body.appendChild(document.createElement("input"));
    expect(teclar("n", campo)).toBeNull();
    expect(teclar("/", campo)).toBeNull();
  });

  it("não vale com Ctrl, Cmd ou Alt (Ctrl+N é do navegador)", () => {
    expect(teclar("n", document.body, { ctrlKey: true })).toBeNull();
    expect(teclar("n", document.body, { metaKey: true })).toBeNull();
    expect(teclar("n", document.body, { altKey: true })).toBeNull();
  });

  it("não vale com uma folha aberta", () => {
    document.body.appendChild(document.createElement("dialog")).setAttribute("open", "");
    expect(teclar("n")).toBeNull();
  });
});
