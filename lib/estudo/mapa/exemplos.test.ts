import { describe, expect, it } from "vitest";
import { EXEMPLOS_MAPA } from "./exemplos";
import { montarArvore } from "./mapa";

describe("EXEMPLOS_MAPA", () => {
  it("os quatro domínios", () => {
    expect(EXEMPLOS_MAPA.map((e) => e.dominio)).toEqual(["codigo", "hardware", "saude", "pesquisa"]);
  });
  it.each(EXEMPLOS_MAPA.map((e) => [e.dominio, e] as const))("%s: árvore, ids únicos, relações válidas, estados variados", (_d, e) => {
    expect(montarArvore(e.mapa)).not.toBeNull();
    const ids = e.mapa.nos.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    const tem = new Set(ids);
    expect(e.mapa.relacoes.length).toBeGreaterThan(0);
    for (const r of e.mapa.relacoes) { expect(tem.has(r.de)).toBe(true); expect(tem.has(r.para)).toBe(true); }
    const estados = new Set(e.mapa.nos.map((n) => n.estado));
    for (const s of ["feito", "agora", "falta"] as const) expect(estados.has(s)).toBe(true);
  });
});
