import { describe, expect, it } from "vitest";
import { fatiasDosModulos, arcoRedondo, linhaDeArco, letraQueCabe, linhasDoNome } from "./anel";

const V = Math.PI * 2;
describe("fatiasDosModulos", () => {
  it("4 fases: a 1ª centrada embaixo, a 4ª em cima, sem sobrar nem sobrepor", () => {
    const f = fatiasDosModulos([5, 3, 4, 3]);
    expect(f[0]!.ini + f[0]!.span / 2).toBeCloseTo(Math.PI / 2);
    expect(f[3]!.ini + f[3]!.span / 2).toBeCloseTo((Math.PI * 3) / 2);
    expect(f.reduce((s, x) => s + x.span, 0)).toBeCloseTo(V);
    expect(f[0]!.ini + f[0]!.span).toBeCloseTo(f[1]!.ini);
    expect(f[1]!.ini + f[1]!.span).toBeCloseTo(f[3]!.ini);
    expect(f[3]!.ini + f[3]!.span).toBeCloseTo(f[2]!.ini);
  });
  it("outro número de módulos segue em volta e fecha a volta (módulo vazio conta 1)", () => {
    for (const n of [[2], [3, 0], [1, 2, 3, 4, 5]]) {
      const f = fatiasDosModulos(n);
      expect(f.reduce((s, x) => s + x.span, 0)).toBeCloseTo(V);
      f.slice(1).forEach((x, i) => expect(x.ini).toBeCloseTo(f[i]!.ini + f[i]!.span));
    }
    expect(fatiasDosModulos([])).toEqual([]);
  });
});
it("o nome quebra no espaço ou no hífen e não perde letra", () => {
  expect(linhasDoNome("Crânio")).toEqual(["Crânio"]);
  expect(linhasDoNome("Anti-hipertensivos")).toEqual(["Anti-", "hipertensivos"]);
  expect(linhasDoNome("Treino e avaliação")).toEqual(["Treino e", "avaliação"]);
  expect(linhasDoNome("Eletroencefalograma")).toEqual(["Eletroencefalograma"]);
});
it("a letra encolhe para caber e nunca some", () => {
  expect(letraQueCabe(["oi"], 60, 30, 8)).toBe(8);
  expect(letraQueCabe(["Eletroencefalograma"], 57, 30, 8)).toBeCloseTo(5);
  expect(letraQueCabe(["x"], 60, 0.5, 8)).toBe(2.5);
});

it("a peça arredondada: fecha o desenho, tem os dois arcos e os quatro cantos", () => {
  const d = arcoRedondo(100, 180, 0, Math.PI / 4);
  expect(d.startsWith("M")).toBe(true);
  expect(d.endsWith("Z")).toBe(true);
  expect(d.match(/A/g)).toHaveLength(2);
  expect(d.match(/Q/g)).toHaveLength(4);
  expect(d).not.toContain("NaN");
});
it("a peça arredondada: estreita demais para o vão não desenha nada; o canto encolhe na peça fina", () => {
  expect(arcoRedondo(100, 180, 0, 0.01)).toBe("");
  expect(arcoRedondo(100, 104, 0, 1, 9)).not.toContain("NaN");
});
it("a linha de arco: de trás para a frente começa no fim (o texto de baixo fica de pé)", () => {
  expect(linhaDeArco(100, 0, Math.PI / 2)).toBe("M300 200 A100 100 0 0 1 200 300");
  expect(linhaDeArco(100, 0, Math.PI / 2, false)).toBe("M200 300 A100 100 0 0 0 300 200");
});
