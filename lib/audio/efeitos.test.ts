import { afterEach, describe, expect, it, vi } from "vitest";
import { notasDo, tocarEfeito } from "./efeitos";

afterEach(() => vi.unstubAllGlobals());
describe("efeitos do estudo", () => {
  it("o acerto sobe, e sobe mais a cada acerto seguido (até um teto); o erro desce e é mais grave", () => {
    const [a, b] = notasDo("acerto", 1), [c] = notasDo("acerto", 3), erro = notasDo("erro");
    expect(b!.hz).toBeGreaterThan(a!.hz);
    expect(c!.hz).toBeGreaterThan(a!.hz);
    expect(notasDo("acerto", 99)).toEqual(notasDo("acerto", 6));
    expect(erro[1]!.hz).toBeLessThan(erro[0]!.hz);
    expect(erro[0]!.hz).toBeLessThan(a!.hz);
  });
  it("lição < fase < estudo: cada conquista maior dura mais", () => {
    const fim = (e: "licao" | "fase" | "estudo") => Math.max(...notasDo(e).map((n) => n.em + n.dura));
    expect(fim("licao")).toBeLessThan(fim("fase"));
    expect(fim("fase")).toBeLessThan(fim("estudo"));
  });
  it("navegador sem Web Audio, ou que recusa: não quebra", () => {
    vi.stubGlobal("window", {});
    expect(() => tocarEfeito("acerto")).not.toThrow();
    vi.stubGlobal("window", { AudioContext: class { constructor() { throw new Error("não"); } } });
    expect(() => tocarEfeito("erro")).not.toThrow();
  });
});
