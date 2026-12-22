import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { FASES, giroDoNome, linhaDoNome, ponto } from "./anelGeometria";

describe("anel da landing", () => {
  it("as fases fecham a volta inteira, sem buraco nem sobreposição", () => {
    const pedacos = FASES.map((f) => [f.ini % 360, f.span] as const).sort((a, b) => a[0] - b[0]);
    expect(pedacos.reduce((s, [, span]) => s + span, 0)).toBe(360);
    pedacos.forEach(([ini, span], i) => expect((ini + span) % 360).toBe(pedacos[(i + 1) % pedacos.length]![0]));
  });
  it("Fundamento centrado embaixo e Final centrado em cima", () => {
    const meio = (id: string) => { const f = FASES.find((x) => x.id === id)!; return f.ini + f.span / 2; };
    expect(ponto(100, meio("fundamento"))).toEqual([0, 100]);
    expect(ponto(100, meio("final"))[1]).toBe(-100);
  });
  it("nenhum nome de lição fica de cabeça para baixo", () => {
    for (let a = 0; a < 720; a += 15) expect(Math.abs(giroDoNome(a) > 180 ? giroDoNome(a) - 360 : giroDoNome(a))).toBeLessThanOrEqual(90);
  });
  it("o nome da fase de baixo corre da esquerda para a direita", () => {
    const [x1] = linhaDoNome(100, 30, 150).slice(1).split(" ").map(Number);
    expect(x1).toBeLessThan(0);
  });
  it("os 7 idiomas têm todas as lições e fases", () => {
    for (const l of ["pt", "en", "es", "fr", "de", "ko", "zh"]) {
      const a = JSON.parse(readFileSync(`public/locales/${l}/common.json`, "utf8")).landing.anel_pasta;
      for (const f of FASES) {
        expect(a.fases[f.id], `${l} ${f.id}`).toBeTruthy();
        for (const lic of f.licoes) expect(a.licoes[lic], `${l} ${lic}`).toBeTruthy();
      }
    }
  });
});
