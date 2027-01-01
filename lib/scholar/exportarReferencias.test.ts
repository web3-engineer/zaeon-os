import { describe, expect, it } from "vitest";
import { citacoesEmBibtex, citacoesEmRis, nomeInvertido, paraBib } from "./exportarReferencias";
import { lerReferencias } from "./importarReferencias";

const REFS = [
  { title: "Águas do semiárido: 50% & mais", authors: ["Ana Costa", "Lima, Beto"], year: 2019, venue: "Ciência Hoje", doi: "10.5555/xyz", url: "https://exemplo.org/a" },
  { title: "Solos {do} sertão\ncom quebra", authors: ["João da Costa"], year: 2019, url: "javascript:alert(1)" },
  { title: "  ", authors: ["Ninguém"] },
  { title: "Sem autor", authors: [] },
];

describe("levar as citações salvas para um gerenciador", () => {
  it("BibTeX: chave sem repetir, autor invertido, sinais do LaTeX com barra, chaves e quebra de linha fora, endereço só http(s)", () => {
    const b = citacoesEmBibtex(REFS);
    expect(b).toContain("@article{costa2019,\n  title = {Águas do semiárido: 50\\% \\& mais},\n  author = {Costa, Ana and Lima, Beto},\n  year = {2019},\n  journal = {Ciência Hoje},\n  doi = {10.5555/xyz},\n  url = {https://exemplo.org/a}\n}");
    expect(b).toContain("@misc{costa2019b,\n  title = {Solos do sertão com quebra},\n  author = {Costa, João da},\n  year = {2019}\n}");
    expect(b).toContain("@misc{ref,\n  title = {Sem autor}\n}"); expect(b).not.toContain("javascript"); expect(b.match(/^@/gm)).toHaveLength(3);
    expect(paraBib("a_b {x} \\cmd #1")).toBe("a\\_b x cmd \\#1"); expect(nomeInvertido("Maria de Souza")).toBe("Souza, Maria de"); expect(nomeInvertido("Platão")).toBe("Platão");
    expect(citacoesEmBibtex([])).toBe(""); expect(citacoesEmRis([])).toBe("");
  });

  it("RIS: um registro por citação, fechado com ER, sem a de título vazio", () => {
    const r = citacoesEmRis(REFS);
    expect(r.startsWith("TY  - JOUR\nAU  - Costa, Ana\nAU  - Lima, Beto\nTI  - Águas do semiárido: 50% & mais\nJO  - Ciência Hoje\nPY  - 2019\nDO  - 10.5555/xyz\nUR  - https://exemplo.org/a\nER  - \n\nTY  - GEN\n")).toBe(true);
    expect(r.match(/^ER {2}- $/gm)).toHaveLength(3); expect(r).not.toContain("javascript");
  });

  it("ida e volta: o que sai daqui o leitor de importação lê de novo igual", () => {
    const esperado = [{ titulo: "Águas do semiárido: 50% & mais", autores: ["Ana Costa", "Beto Lima"], ano: 2019, veiculo: "Ciência Hoje", doi: "10.5555/xyz", url: "https://exemplo.org/a" }];
    expect(lerReferencias(citacoesEmRis(REFS.slice(0, 1))).refs).toEqual(esperado);
    expect(lerReferencias(citacoesEmBibtex(REFS.slice(0, 1))).refs).toEqual(esperado);
  });
});
