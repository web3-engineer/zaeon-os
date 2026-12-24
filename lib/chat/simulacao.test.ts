import { describe, expect, it } from "vitest";
import { compilarComVariaveis, compilarExpr } from "./expr";
import { parseSimulacao, tracar, valoresIniciais } from "./simulacao";
import { parseCodigoPassos } from "./codigoPassos";

const queda = (o: object = {}) => JSON.stringify({
  titulo: "Para cima", x: { rotulo: "Tempo", unidade: "s", faixa: [0, 4] }, y: { rotulo: "Altura", unidade: "m" },
  parametros: [{ nome: "v", rotulo: "Velocidade inicial", unidade: "m/s", min: 5, max: 30, valor: 20 }],
  curvas: [{ expr: "v*x - 9.8*x^2/2", rotulo: "Altura" }], ...o,
});

describe("a curva tem de usar x", () => {
  it("o controle com o nome do eixo é recusado", () => {
    const r = parseSimulacao(JSON.stringify({ x: { rotulo: "h", faixa: [-0.5, 0.5] }, y: { rotulo: "q" }, parametros: [{ nome: "h", rotulo: "h", min: 0.1, max: 0.5, valor: 0.2 }], curvas: [{ expr: "(sqrt(5+h)-sqrt(5))/h", rotulo: "q" }] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toContain("nenhuma curva usa x");
  });
});

describe("expressão com variáveis", () => {
  it("usa os valores de cada vez, com multiplicação implícita, e não vaza para o compilarExpr", () => {
    const f = compilarComVariaveis("m*x + 2b", ["m", "b"]);
    expect(f(3, { m: 2, b: 1 })).toBe(8);
    expect(f(3, { m: 0, b: 5 })).toBe(10);
    expect(() => compilarExpr("m*x")).toThrow();
  });
  it("nome que esconde x, constante ou função não passa", () => {
    for (const n of ["x", "e", "pi", "sin", "V", "__proto__", "constructor "]) expect(() => compilarComVariaveis("x", [n])).toThrow();
  });
});

describe("parseSimulacao", () => {
  it("a conta é a da física: 20 m/s para cima chega a 20,4 m", () => {
    const r = parseSimulacao(queda());
    if (!r.ok) throw new Error(r.erro);
    const v = valoresIniciais(r.spec), pico = Math.max(...tracar(r.spec.curvas[0], r.spec.x.faixa, v).flat().map((p) => p[1]));
    expect(pico).toBeCloseTo(20 ** 2 / (2 * 9.8), 1);
    // a janela do y cabe a velocidade máxima (30 m/s → 45,9 m): mexer no controle não tira a curva da tela
    expect(r.spec.y.faixa[1]).toBeGreaterThan(44);
  });
  it("a unidade em LaTeX vira texto", () => {
    const r = parseSimulacao(queda({ y: { unidade: "m/s^{2}" }, x: { unidade: "\\text{m}\\cdot s^{-1}", faixa: [0, 4] } }));
    expect(r.ok && [r.spec.y.unidade, r.spec.x.unidade]).toEqual(["m/s²", "m· s⁻¹"]);
  });
  it.each([
    ["{", "inválido"],
    [queda({ parametros: [] }), "pelo menos um parâmetro"],
    [queda({ parametros: [{ nome: "x", min: 0, max: 1 }] }), "não serve"],
    [queda({ parametros: [{ nome: "v", min: 5, max: 30 }, { nome: "k", min: 0, max: 1 }] }), "não muda nenhuma curva"],
    [queda({ curvas: ["alert(1)"] }), "não entendi"],
    [queda({ curvas: ["sqrt(0-100-v-x)"] }), "quase não existe"],
    [queda({ y: { faixa: [500, 600] } }), "fora da faixa"],
    [queda({ x: {} }), "eixo x"],
  ])("recusa o que não ensina: %s", (json, motivo) => {
    const r = parseSimulacao(json);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toContain(motivo);
  });
});

describe("parseCodigoPassos", () => {
  const bom = { lang: "python", codigo: "a = 1\nb = 2\n\nprint(a)", passos: [{ linhas: [1, 2], explica: "guarda" }, { linhas: [4], explica: "mostra" }] };
  it("cada passo vira um intervalo de linhas", () => {
    const r = parseCodigoPassos(JSON.stringify(bom));
    expect(r.ok && r.spec.passos).toEqual([{ de: 1, ate: 2, explica: "guarda" }, { de: 4, ate: 4, explica: "mostra" }]);
  });
  it.each([
    [{ ...bom, passos: [bom.passos[0], { linhas: [9], explica: "x" }] }, "linha 9"],
    [{ ...bom, passos: [bom.passos[0], { linhas: [3], explica: "x" }] }, "vazia"],
    [{ ...bom, passos: [bom.passos[0]] }, "dois passos"],
    [{ ...bom, passos: [bom.passos[0], { linhas: [1] }] }, "explicação"],
    [{ ...bom, codigo: "x\n".repeat(60) }, "40 linhas"],
  ])("recusa passo que não aponta para código", (o, motivo) => {
    const r = parseCodigoPassos(JSON.stringify(o));
    expect(!r.ok && r.erro).toContain(motivo);
  });
});
