import { describe, expect, it } from "vitest";
import { coletivoOn } from "./flag";

describe("coletivoOn", () => {
  it("liga com ESTUDO_COLETIVO=1 e o canal do Escritório ligado", () => {
    expect(coletivoOn({ ESTUDO_COLETIVO: "1", NEXT_PUBLIC_ESCRITORIO_COWORK: "1" })).toBe(true);
    expect(coletivoOn({ ESTUDO_COLETIVO: "1", MENSAGENS: "1" })).toBe(true);
  });
  it("sem canal ligado, fica desligada (o coletivo mora num canal)", () => {
    expect(coletivoOn({ ESTUDO_COLETIVO: "1" })).toBe(false);
  });
  it("sem a variável ou com 0, desligada", () => {
    expect(coletivoOn({ NEXT_PUBLIC_ESCRITORIO_COWORK: "1" })).toBe(false);
    expect(coletivoOn({ ESTUDO_COLETIVO: "0", NEXT_PUBLIC_ESCRITORIO_COWORK: "1" })).toBe(false);
  });
});
