import { describe, expect, it } from "vitest";
import { caixaDoBoard, lerCaixaDoBoard, textoDaFala } from "./falaBoard";

const B = "b".repeat(24), U = "a".repeat(24);
describe("falar no board", () => {
  it("caixa de voz: nome e leitura", () => {
    expect(lerCaixaDoBoard(caixaDoBoard(B, U))).toEqual({ boardId: B, userId: U });
    expect(lerCaixaDoBoard(`presence-estudos-${B}`)).toBeNull();
  });
  it("texto: aparado, vazio e grande demais recusados", () => {
    expect(textoDaFala("  oi gente  ")).toBe("oi gente");
    expect(textoDaFala("   ")).toBeNull();
    expect(textoDaFala("x".repeat(1001))).toBeNull();
    expect(textoDaFala(42)).toBeNull();
  });
});
