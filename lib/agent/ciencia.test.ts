import { describe, expect, it } from "vitest";
import { compararMedias, conteudoGC, correlacao, descrever, limparSeq, massaDaProteina, massaMolar, pDoT, reversoComplementar, tCritico, tamanhoDaAmostra, tipoDaSeq, tmDoIniciador, traduzir, zDe } from "./ciencia";
import { TOOLS_CIENCIA, rodarEstatistica, rodarMassaMolar, rodarSequencia, rodarViga } from "./toolsCiencia";

const claim = (r: { ok: boolean; findings?: { claim: string }[] }) => r.findings?.[0]?.claim ?? "";

describe("estatística", () => {
  it("distribuições batem com as tabelas", () => {
    expect(pDoT(2.228, 10)).toBeCloseTo(0.05, 3);
    expect(pDoT(0, 5)).toBeCloseTo(1, 6);
    expect(tCritico(4)).toBeCloseTo(2.776, 2);
    expect(tCritico(1000)).toBeCloseTo(1.962, 2);
    expect(zDe(0.975)).toBeCloseTo(1.96, 3);
    expect(zDe(0.5)).toBeCloseTo(0, 6);
  });
  it("descreve uma lista", () => {
    const d = descrever([2, 4, 4, 4, 5, 5, 7, 9])!;
    expect(d).toMatchObject({ n: 8, media: 5, mediana: 4.5, min: 2, max: 9, q1: 4, q3: 5.5 });
    expect(d.desvio).toBeCloseTo(2.138, 3);
    expect(d.ic95![0]).toBeCloseTo(5 - 2.365 * 2.138 / Math.sqrt(8), 2);
    expect(descrever([])).toBeNull();
    expect(descrever([3])!.ic95).toBeNull();
  });
  it("compara dois grupos (Welch) e mede correlação", () => {
    const c = compararMedias([7.1, 7.4, 6.8, 7.6, 7.2], [5.9, 6.4, 5.2, 6.1, 5.6])!;
    expect(c.diferenca).toBeCloseTo(1.38, 2);
    expect(c.t).toBeCloseTo(5.587, 2);
    expect(c.p).toBeLessThan(0.01);
    expect(c.d).toBeGreaterThan(0.8);
    expect(c.leitura).toContain("efeito grande");
    expect(compararMedias([1], [2, 3])).toBeNull();
    expect(compararMedias([1, 1], [1, 1])).toBeNull();
    const r = correlacao([1, 2, 3, 4, 5], [2, 4, 5, 4, 5])!;
    expect(r.r).toBeCloseTo(0.7746, 3);
    expect(r.p).toBeCloseTo(0.124, 2);
    expect(correlacao([1, 2, 3], [5, 5, 5])).toBeNull();
  });
  it("tamanho de amostra clássico: d = 0,5 pede 63 por grupo", () => {
    expect(tamanhoDaAmostra(0.5)).toBe(63);
    expect(tamanhoDaAmostra(0.8)).toBe(25);
    expect(tamanhoDaAmostra(0)).toBeNull();
  });
});

describe("sequências", () => {
  it("lê FASTA, reconhece o tipo e faz as contas", () => {
    const s = limparSeq(">gene x\nATGGCC attt\n10 TAA");
    expect(s).toBe("ATGGCCATTTTAA");
    expect(tipoDaSeq(s)).toBe("dna"); expect(tipoDaSeq("AUGC")).toBe("rna"); expect(tipoDaSeq("MKWVTF")).toBe("proteina"); expect(tipoDaSeq("XYZ123")).toBeNull();
    expect(conteudoGC("GGCCAATT")).toBe(0.5);
    expect(reversoComplementar("ATGC")).toBe("GCAT");
    expect(traduzir("ATGGCCATTTAA")).toBe("MAI*");
    expect(traduzir("AUGGCCAUUUAA", 0, true)).toBe("MAI");
    expect(traduzir("AATGGCC", 1)).toBe("MA");
    expect(tmDoIniciador("ATGCATGCAT")).toBe(2 * 6 + 4 * 4);
    expect(massaDaProteina("G")).toBeCloseTo(75.067, 2);
    expect(massaDaProteina("GB")).toBeNull();
  });
});

describe("massa molar", () => {
  it("fórmulas simples, com parênteses e hidratadas", () => {
    const m = (f: string) => { const r = massaMolar(f); return "erro" in r ? NaN : r.massa; };
    expect(m("H2O")).toBeCloseTo(18.015, 2);
    expect(m("C6H12O6")).toBeCloseTo(180.156, 2);
    expect(m("Ca(OH)2")).toBeCloseTo(74.092, 2);
    expect(m("CuSO4·5H2O")).toBeCloseTo(249.68, 1);
    expect(m("Al2(SO4)3")).toBeCloseTo(342.13, 1);
    expect(m("H₂O")).toBeCloseTo(18.015, 2);
    expect(massaMolar("Xx2")).toEqual({ erro: "elemento desconhecido: Xx" });
    expect(massaMolar("Ca(OH")).toEqual({ erro: "parêntese sem par" });
    expect(massaMolar("")).toEqual({ erro: "fórmula vazia" });
    const agua = massaMolar("H2O"); expect("erro" in agua ? 0 : agua.composicao[0]).toMatchObject({ elemento: "O" });
  });
});

describe("as ferramentas", () => {
  it("devolvem frase com os números e erro claro quando falta dado", () => {
    expect(TOOLS_CIENCIA.map((t) => t.name)).toEqual(["estatistica", "sequencia", "massa_molar", "viga"]);
    expect(claim(rodarViga({ apoio: "engastada", vao: 500, secao: "retangular", largura: 20, altura: 10, forca: 100, material: "Aço" }))).toContain("tensão máxima de 150 MPa no engaste");
    expect(rodarViga({ apoio: "engastada", vao: 500, secao: "retangular", material: "vibranium" }).ok).toBe(false);
    expect(TOOLS_CIENCIA.every((t) => t.risk === "read")).toBe(true);
    expect(claim(rodarEstatistica({ operacao: "descrever", a: "2; 4; 4; 4; 5; 5; 7; 9" }))).toContain("média = 5");
    expect(claim(rodarEstatistica({ operacao: "comparar", a: [7.1, 7.4, 6.8, 7.6, 7.2], b: [5.9, 6.4, 5.2, 6.1, 5.6] }))).toMatch(/Welch.*p < 0,001|Welch.*p = 0[.,]00/);
    expect(claim(rodarEstatistica({ operacao: "tamanho_amostra", efeito: 0.5 }))).toContain("63 por grupo");
    expect(rodarEstatistica({ operacao: "comparar", a: [1], b: [] }).ok).toBe(false);
    expect(claim(rodarSequencia({ sequencia: "ATGGCCATTTAA", operacao: "traduzir" }))).toContain("MAI*");
    expect(claim(rodarSequencia({ sequencia: "MKWVTF" }))).toContain("6 aminoácidos");
    expect(rodarSequencia({ sequencia: "olá mundo!" }).ok).toBe(false);
    expect(claim(rodarMassaMolar({ formula: "NaCl", gramas: 58.44 }))).toMatch(/58[.,]44 g\/mol.*são 1 mol|são 1[.,]0* ?mol/);
    expect(rodarMassaMolar({ formula: "Zz" }).ok).toBe(false);
  });
});
