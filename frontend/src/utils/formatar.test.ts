import { describe, expect, it } from "vitest";

import { lerValor } from "./formatar";

describe("lerValor", () => {
  it.each([
    ["49,90", 49.9],
    ["1.500,00", 1500],
    ["1.500", 1500],
    ["R$ 2.400,50", 2400.5],
    ["10", 10],
    ["0,5", 0.5],
  ])("lê %j como %d", (texto, esperado) => {
    expect(lerValor(texto)).toBe(esperado);
  });

  it.each(["", "abc", "49,999", "1,2,3", "-5", "12.34.5"])("recusa %j", (texto) => {
    expect(lerValor(texto)).toBeNull();
  });
});
