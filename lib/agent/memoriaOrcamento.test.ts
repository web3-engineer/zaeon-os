import { describe, expect, it } from "vitest";
import { caberNoOrcamento, cortarNaFrase } from "./memoriaOrcamento";

const m = (n: number, letra = "a") => ({ text: letra.repeat(n), id: `${letra}${n}` });

describe("orçamento das lembranças", () => {
  it("entram em ordem até encher; a que não cabe fica de fora, mas uma menor depois dela ainda entra", () => {
    const r = caberNoOrcamento([m(400), m(500, "b"), m(300, "c"), m(90, "d")], 1000);
    expect(r.dentro.map((x) => x.id)).toEqual(["a400", "b500", "d90"]); expect(r.deFora).toBe(1); expect(r.letras).toBe(990);
  });
  it("a primeira sempre entra: maior que o teto, é cortada numa frase", () => {
    const longa = { text: `${"Primeira frase com bastante texto para passar do mínimo do corte. ".repeat(6)}Resto que não cabe mais aqui no fim.` };
    const r = caberNoOrcamento([longa, m(50)], 300);
    expect(r.dentro).toHaveLength(1); expect(r.dentro[0].text.length).toBeLessThanOrEqual(300); expect(r.dentro[0].text.endsWith("corte.")).toBe(true); expect(r.deFora).toBe(1);
    expect(longa.text.length).toBeGreaterThan(300);
  });
  it("vazias não contam; tudo cabendo, nada fica de fora", () => {
    expect(caberNoOrcamento([{ text: "  " }, m(10), m(20, "b")], 100)).toEqual({ dentro: [m(10), m(20, "b")], deFora: 0, letras: 30 });
    expect(caberNoOrcamento([], 100)).toEqual({ dentro: [], deFora: 0, letras: 0 });
  });
  it("sem frase inteira que caiba, corta na palavra e marca com reticências", () => {
    expect(cortarNaFrase("palavra ".repeat(50), 30)).toBe("palavra palavra palavra…"); expect(cortarNaFrase("curto", 30)).toBe("curto");
  });
});
