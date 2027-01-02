import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CICLO_S } from "./cicloFundo";
import { DURACAO_S, FASES, GATILHO, JANELA_FIM, MASCARA_AGENTE, alvosDosAgentes, celulasDoAgente, faseNeural, redeEmCamadas, sorteio } from "./interludioNeural";
import { ENTRADAS, cobertura } from "./matrixVeu";

describe("o roteiro do mergulho no cérebro", () => {
  it("as fases vão em ordem e cobrem o trecho inteiro", () => {
    expect(FASES.map((f) => f.fase)).toEqual(["neuronios", "rede", "agentes", "quebra", "atomo"]);
    expect(faseNeural(0)).toEqual({ fase: "neuronios", p: 0 });
    expect(faseNeural(DURACAO_S).fase).toBe("atomo"); expect(faseNeural(DURACAO_S).p).toBe(1);
    expect(faseNeural(-3).fase).toBe("neuronios"); expect(faseNeural(99).p).toBe(1);
    for (let t = 0; t <= DURACAO_S; t += 0.05) { const { p } = faseNeural(t); expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(1); }
  });
  it("começa quando o cérebro acabou de encher a tela, com o véu aberto, e a janela fecha antes do cosmos", () => {
    const css = readFileSync("components/sub/hero-aquario.module.css", "utf8");
    const cerebro = css.slice(css.lastIndexOf("@keyframes aproximar-cerebro {")).split("\n}")[0];
    expect(cerebro).toMatch(new RegExp(`\\n\\s*${GATILHO * 100}% \\{ opacity: 1; width: max\\(`));   // o quadro de tela cheia
    const cosmos = ENTRADAS.find((e) => e.cena === "cosmos")!;
    expect(cobertura(GATILHO * CICLO_S)).toBe(0);
    expect(JANELA_FIM).toBeGreaterThan(GATILHO + 0.05); expect(JANELA_FIM).toBeLessThan(cosmos.em);
  });
});

describe("o agente e a rede", () => {
  it("o agente é um desenho regular e simétrico, com olhos", () => {
    const largura = MASCARA_AGENTE[0].length;
    for (const l of MASCARA_AGENTE) { expect(l.length).toBe(largura); expect([...l].reverse().join("")).toBe(l); }
    expect(celulasDoAgente().length).toBeGreaterThan(40);
    expect(MASCARA_AGENTE[4]).toContain(".");   // os olhos são furos
  });
  it("a rede cabe na tela e liga cada camada à seguinte", () => {
    const { nos, fios } = redeEmCamadas();
    expect(nos.length).toBe(26); expect(fios.length).toBe(4 * 6 + 6 * 6 + 6 * 6 + 6 * 4);
    for (const n of nos) { expect(n.x).toBeGreaterThan(0.05); expect(n.x).toBeLessThan(0.95); expect(n.y).toBeGreaterThan(0.05); expect(n.y).toBeLessThan(0.95); }
    for (const [a, b] of fios) expect(nos[b].camada - nos[a].camada).toBe(1);
  });
  it("três agentes no alto, três nós diferentes das camadas do meio, quebrados um depois do outro dentro da fase", () => {
    const { nos } = redeEmCamadas(), alvos = alvosDosAgentes(nos);
    expect(new Set(alvos.map((a) => a.no)).size).toBe(3);
    for (const a of alvos) { expect([1, 2, 3]).toContain(nos[a.no].camada); expect(nos[a.no].y).toBeLessThan(0.35); expect(faseNeural(a.quebra).fase).toBe("quebra"); }
    expect(alvos.map((a) => a.quebra)).toEqual([...alvos.map((a) => a.quebra)].sort((x, y) => x - y));
  });
  it("o sorteio se repete com a mesma semente", () => {
    const a = sorteio(7), b = sorteio(7), c = sorteio(8);
    const va = [a(), a(), a()], vb = [b(), b(), b()];
    expect(va).toEqual(vb); expect(c()).not.toBe(va[0]);
    for (const v of va) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
});
