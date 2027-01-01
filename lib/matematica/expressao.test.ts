import { describe, expect, it } from "vitest";
import { lerExpressao } from "./expressao";

const v = (t: string, x = 0, tt = 0) => { const r = lerExpressao(t, ["x", "t"]); if (!r.ok) throw new Error(r.erro); return r.f({ x, t: tt }); };
const erro = (t: string) => { const r = lerExpressao(t, ["x", "t"]); return r.ok ? "" : r.erro; };
describe("leitor de expressão matemática", () => {
  it("contas, precedência, potência à direita e sinal", () => {
    expect(v("1 + 2 * 3")).toBe(7); expect(v("(1 + 2) * 3")).toBe(9); expect(v("2 ^ 3 ^ 2")).toBe(512); expect(v("-x^2", 3)).toBe(-9); expect(v("2^-1")).toBe(0.5); expect(v("10 / 4 - 1")).toBe(1.5); expect(v("--3")).toBe(3); expect(v("1,5 + 0.5")).toBe(2); expect(v(".5 + ,5")).toBe(1);
    expect(v("7 − 2 × 3 ÷ 6")).toBe(6);
  });
  it("variáveis, constantes, funções em português e multiplicação implícita", () => {
    expect(v("x + t", 2, 3)).toBe(5); expect(v("2x", 4)).toBe(8); expect(v("3(x + 1)", 1)).toBe(6); expect(v("2 sen(x)", Math.PI / 2)).toBeCloseTo(2); expect(v("x x", 3)).toBe(9); expect(v("2x^2", 3)).toBe(18);
    expect(v("raiz(16) + abs(-2)")).toBe(6); expect(v("cos(pi)")).toBeCloseTo(-1); expect(v("ln(e)")).toBeCloseTo(1); expect(v("log(1000)")).toBeCloseTo(3); expect(v("SEN(X)", Math.PI / 2)).toBeCloseTo(1); expect(v("tg(0) + π")).toBeCloseTo(Math.PI);
    const r = lerExpressao("sen(x) + 1", ["x", "t"]); expect(r.ok && r.variaveis).toEqual(["x"]); expect(Number.isNaN(v("raiz(x)", -1))).toBe(true); expect(v("1/x", 0)).toBe(Infinity);
  });
  it("erros em palavras, sem estourar", () => {
    expect(erro("")).toBe("escreva uma fórmula"); expect(erro("2 +")).toBe("a fórmula termina no meio"); expect(erro("(x + 1")).toBe("falta fechar um parêntese"); expect(erro("x + 1)")).toBe("sobrou um parêntese fechando");
    expect(erro("sen x")).toBe("depois de sen vem um parêntese: sen(…)"); expect(erro("y + 1")).toContain("não conheço “y”"); expect(erro("x $ 2")).toBe("não entendi o símbolo “$”"); expect(erro("sen(x")).toBe("falta fechar o parêntese de sen(");
    expect(erro("x".repeat(301))).toContain("passa de 300"); expect(erro("(".repeat(80) + "x" + ")".repeat(80))).toContain("parênteses demais"); expect(erro("2 * * 3")).toBe("não esperava “*” aqui"); expect(erro("1, 2")).toContain("só dentro de um número");
  });
  it("não alcança nada fora da lista: nomes do JavaScript são só nomes desconhecidos", () => {
    for (const t of ["constructor(1)", "__proto__", "toString(1)", "alert(1)", "process", "hasOwnProperty(1)"]) expect(erro(t)).toContain("não conheço");
  });
});
