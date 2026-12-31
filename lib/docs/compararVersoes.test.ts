import { describe, expect, it } from "vitest";
import { comparacaoEmMarkdown, compararVersoes, diferencaDePalavras } from "./compararVersoes";

const A = "Introdução ao tema.\n\nO método usa doze participantes  e um grupo.\n\nParágrafo que vai sair inteiro daqui.\n\nConclusão final.";
const B = "Introdução ao tema.\n\nO método usa quarenta participantes e um grupo controle.\n\nLimitações: a amostra é pequena.\n\nConclusão final.";
describe("comparar duas versões", () => {
  it("diferença palavra a palavra junta os trechos vizinhos do mesmo tipo", () => {
    expect(diferencaDePalavras("a b c d", "a x y d e")).toEqual([{ t: "a", tipo: "=" }, { t: "b c", tipo: "-" }, { t: "x y", tipo: "+" }, { t: "d", tipo: "=" }, { t: "e", tipo: "+" }]);
    expect(diferencaDePalavras("igual", "igual")).toEqual([{ t: "igual", tipo: "=" }]); expect(diferencaDePalavras("", "novo")).toEqual([{ t: "novo", tipo: "+" }]);
  });
  it("alinha os parágrafos: igual, reescrito (com a diferença), retirado e novo", () => {
    const c = compararVersoes(A, B);
    expect(c).toMatchObject({ iguais: 2, mudaram: 1, sairam: 1, novos: 1, palavrasAntes: 19, palavrasDepois: 19, cortado: false });
    expect(c.blocos.map((b) => b.tipo)).toEqual(["igual", "mudou", "saiu", "novo", "igual"]);
    expect(c.blocos[1]).toMatchObject({ partes: [{ t: "O método usa", tipo: "=" }, { t: "doze", tipo: "-" }, { t: "quarenta", tipo: "+" }, { t: "participantes e um", tipo: "=" }, { t: "grupo.", tipo: "-" }, { t: "grupo controle.", tipo: "+" }] });
  });
  it("versões iguais, vazias e só espaço diferente não acusam mudança; tudo novo e tudo retirado", () => {
    expect(compararVersoes(A, A.replace(/\n\n/g, "\n \n\n"))).toMatchObject({ iguais: 4, mudaram: 0, sairam: 0, novos: 0 }); expect(compararVersoes("", "")).toMatchObject({ blocos: [], iguais: 0 });
    expect(compararVersoes("", "Um.\n\nDois.").blocos).toEqual([{ tipo: "novo", texto: "Um." }, { tipo: "novo", texto: "Dois." }]); expect(compararVersoes("Um.", "").blocos).toEqual([{ tipo: "saiu", texto: "Um." }]);
  });
  it("o par parecido é achado mesmo com um parágrafo retirado antes e um novo depois", () => {
    const c = compararVersoes("Topo.\n\nOs dados foram coletados em uma sessão.\n\nOs resultados sugerem um efeito forte.\n\nFim.", "Topo.\n\nOs resultados sugerem um efeito moderado, com intervalo de confiança largo.\n\nLimitações: não houve grupo controle.\n\nFim.");
    expect(c.blocos.map((b) => b.tipo)).toEqual(["igual", "saiu", "mudou", "novo", "igual"]); expect(c).toMatchObject({ mudaram: 1, sairam: 1, novos: 1 });
    expect(compararVersoes("Sim.", "Não.").blocos.map((b) => b.tipo)).toEqual(["saiu", "novo"]);
  });
  it("parágrafo que trocou de lugar aparece como retirado e novo (limite declarado)", () => {
    const c = compararVersoes("Primeiro bloco aqui.\n\nSegundo bloco ali.", "Segundo bloco ali.\n\nPrimeiro bloco aqui."); expect(c).toMatchObject({ iguais: 1, sairam: 1, novos: 1 });
  });
  it("o resumo em Markdown traz só o que mudou", () => {
    expect(comparacaoEmMarkdown(compararVersoes(A, B), " rascunho 1 ", "")).toBe("# Mudanças de “rascunho 1” para “versão nova”\n\n1 parágrafo reescrito, 1 novo, 1 retirado, 2 iguais. Palavras: 19 antes, 19 depois (0).\n\nReescrito: O método usa ~~doze~~ **quarenta** participantes e um ~~grupo.~~ **grupo controle.**\n\nRetirado: ~~Parágrafo que vai sair inteiro daqui.~~\n\nNovo: **Limitações: a amostra é pequena.**\n");
  });
});
