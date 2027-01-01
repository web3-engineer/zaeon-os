import { describe, expect, it } from "vitest";
import { MODELOS, malhar, medir, modeloPorId, stlBinario, valoresValidos, vistaIsometrica } from "./implicito";

describe("peça por fórmula", () => {
  it("todo modelo, nos valores padrão, vira malha fechada com volume positivo e dentro da caixa", () => {
    for (const m of MODELOS) {
      const p = valoresValidos(m, undefined), malha = malhar(m, p, 28), md = medir(malha), [hx, hy, hz] = m.meiaCaixa(p);
      expect(md.triangulos, m.id).toBeGreaterThan(200); expect(md.fechada, m.id).toBe(true); expect(md.volumeMm3, m.id).toBeGreaterThan(0);
      expect(md.caixa[0]).toBeLessThanOrEqual(2 * hx + 0.01); expect(md.caixa[1]).toBeLessThanOrEqual(2 * hy + 0.01); expect(md.caixa[2]).toBeLessThanOrEqual(2 * hz + 0.01);
      expect(m.conferir?.(p) ?? []).toEqual([]);
    }
  });
  it("o volume bate com a conta: anel = 2π²·R·r², bloco sem furo e sem canto = L·P·A", () => {
    const anel = medir(malhar(modeloPorId("anel"), { raio: 25, tubo: 6 }, 56)).volumeMm3, certo = 2 * Math.PI ** 2 * 25 * 36;
    expect(Math.abs(anel - certo) / certo).toBeLessThan(0.03);
    const bloco = medir(malhar(modeloPorId("bloco"), { largura: 60, profundidade: 40, altura: 20, canto: 0, furo: 0 }, 60));
    expect(Math.abs(bloco.volumeMm3 - 48000) / 48000).toBeLessThan(0.03); expect(bloco.caixa[0]).toBeCloseTo(60, 0); expect(bloco.caixa[2]).toBeCloseTo(20, 0);
    const furado = medir(malhar(modeloPorId("bloco"), { largura: 60, profundidade: 40, altura: 20, canto: 0, furo: 20 }, 60)).volumeMm3, semFuro = 48000 - Math.PI * 100 * 20;
    expect(Math.abs(furado - semFuro) / semFuro).toBeLessThan(0.04);
  });
  it("a treliça giroide é bem mais leve que o cubo cheio, e parede mais grossa pesa mais", () => {
    const g = modeloPorId("giroide"), fina = medir(malhar(g, { lado: 40, celula: 16, parede: 1.6 }, 48)), grossa = medir(malhar(g, { lado: 40, celula: 16, parede: 3 }, 48));
    expect(fina.fechada).toBe(true); expect(fina.volumeMm3).toBeLessThan(0.5 * 64000); expect(fina.volumeMm3).toBeGreaterThan(0.05 * 64000); expect(grossa.volumeMm3).toBeGreaterThan(fina.volumeMm3 * 1.3);
  });
  it("valores de fora são presos nos limites; combinação ruim é dita em palavras; modelo desconhecido cai no primeiro", () => {
    const b = modeloPorId("bloco");
    expect(valoresValidos(b, { largura: 9999, altura: -5, canto: Number.NaN, furo: "x" as never })).toEqual({ largura: 120, profundidade: 40, altura: 4, canto: 4, furo: 10 });
    expect(b.conferir!(valoresValidos(b, { largura: 20, profundidade: 20, furo: 18 }))[0]).toMatch(/menos de 2 mm de parede/);
    expect(modeloPorId("anel").conferir!({ raio: 8, tubo: 10 })[0]).toMatch(/furo do meio some/);
    expect(modeloPorId("giroide").conferir!({ lado: 40, celula: 6, parede: 4 })[0]).toMatch(/vazios fecham/);
    expect(modeloPorId("nao-existe").id).toBe("bloco");
    expect(medir(malhar(b, undefined, 1e9)).fechada).toBe(true); expect(medir(malhar(b, undefined, Number.NaN)).fechada).toBe(true);
  });
  it("o STL binário tem o tamanho certo, conta os triângulos e as normais apontam para fora", () => {
    const malha = malhar(modeloPorId("anel"), undefined, 24), n = malha.triangulos.length / 3, stl = stlBinario(malha, "solid anel ç");
    expect(stl.length).toBe(84 + 50 * n); const dv = new DataView(stl.buffer); expect(dv.getUint32(80, true)).toBe(n);
    expect(new TextDecoder().decode(stl.slice(0, 5))).not.toBe("solid");
    // num toro, a normal de fora tem a mesma direção de (ponto − centro do tubo)
    let certas = 0;
    for (let i = 0; i < n; i++) { const o = 84 + i * 50, nx = dv.getFloat32(o, true), ny = dv.getFloat32(o + 4, true), nz = dv.getFloat32(o + 8, true), x = dv.getFloat32(o + 12, true), y = dv.getFloat32(o + 16, true), z = dv.getFloat32(o + 20, true), r = Math.hypot(x, y) || 1; if (nx * (x - (25 * x) / r) + ny * (y - (25 * y) / r) + nz * z > 0) certas++; }
    expect(certas / n).toBeGreaterThan(0.99);
  });
  it("a vista para a prévia só traz as faces viradas para quem olha, do fundo para a frente", () => {
    const malha = malhar(modeloPorId("bloco"), undefined, 20), faces = vistaIsometrica(malha), n = malha.triangulos.length / 3;
    expect(faces.length).toBeGreaterThan(n * 0.2); expect(faces.length).toBeLessThan(n * 0.8);
    for (const f of faces) { expect(f.luz).toBeGreaterThanOrEqual(0.18); expect(f.luz).toBeLessThanOrEqual(1); expect(f.pontos.every(Number.isFinite)).toBe(true); }
  });
});
