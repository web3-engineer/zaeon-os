import { describe, expect, it } from "vitest";
import { gruposDependentes, retratada, rigorDaPesquisa, sinaisDoVeiculo } from "./rigor";
import type { EvidenceRecord, Paper } from "./types";

const p = (id: string, title: string, authors: string[], extra: Partial<Paper> = {}): Paper => ({ id, title, authors, openAccess: true, sources: ["crossref"], doi: `10.1000/${id}`, venue: "Revista de Fisiologia", ...extra });
const e = (paperId: string, claim: string, verified = true): EvidenceRecord => ({ paperId, claim, quote: "q", confidence: "high", verified, fullTextAvailable: true });

describe("rigor da pesquisa", () => {
  it("retratação pelo título e sinais do veículo (preprint, sem veículo, sem DOI)", () => {
    expect(retratada({ title: "RETRACTED: Um estudo" })).toBe(true);
    expect(retratada({ title: "Withdrawn - outro" })).toBe(true);
    expect(retratada({ title: "Retracting the claim about X" })).toBe(false);
    expect(sinaisDoVeiculo(p("a", "T", ["Silva, A."]))).toEqual([]);
    expect(sinaisDoVeiculo(p("b", "T", [], { venue: "arXiv", doi: undefined, arxivId: "2401.0001" }))).toEqual(["preprint"]);
    expect(sinaisDoVeiculo(p("c", "T", [], { venue: undefined, doi: "10.1101/2024.01.01" }))).toEqual(["preprint"]);
    expect(sinaisDoVeiculo(p("d", "T", [], { venue: " ", doi: undefined }))).toEqual(["sem_veiculo", "sem_doi"]);
    expect(sinaisDoVeiculo(p("x", "RETRACTED: T", []))).toEqual(["retratada"]);
  });

  it("fontes dependentes: o mesmo trabalho em duas versões, e o mesmo grupo de autores", () => {
    const refs = [
      p("a", "Renal filtration under pressure: a review", ["Silva, Ana", "Costa, Bruno", "Lima, Caio"]),
      p("b", "Renal Filtration Under Pressure – A Review", ["Ana Silva", "Bruno Costa"], { venue: "bioRxiv" }),
      p("c", "Glomerular dynamics in rats", ["Ana Silva", "Bruno Costa", "Dora Melo"]),
      p("d", "A different lab on the nephron", ["Silva, Zeca", "Outro, X."]),
      p("f", "Sozinho", ["Silva, Ana"]),
    ];
    const g = gruposDependentes(refs);
    expect(g).toHaveLength(1);
    expect(g[0].ids.sort()).toEqual(["a", "b", "c"]);
    expect(g[0].motivo).toBe("mesmo_trabalho");
  });

  it("a matriz de cobertura conta origens independentes, tira as retratadas e aponta o que ficou sem apoio", () => {
    const refs = [
      p("a", "Renal filtration under pressure: a review", ["Silva, Ana", "Costa, Bruno"]),
      p("b", "Renal filtration under pressure: a review", ["Silva, Ana", "Costa, Bruno"], { venue: "bioRxiv" }),
      p("c", "Independent replication of filtration", ["Outra, Maria", "Pessoa, Joao"]),
      p("r", "RETRACTED: Urine is formed only in the glomerulus", ["Falso, F."]),
      p("z", "Lido e não usado", ["Zed, Z."]),
    ];
    const ev = [e("a", "A filtração ocorre por pressão"), e("b", "A filtração ocorre por pressão", false), e("c", "A filtração  ocorre por pressão"), e("a", "O néfron é a unidade funcional", false), e("r", "A urina se forma só no glomérulo"), e("fantasma", "Sem referência")];
    const r = rigorDaPesquisa(refs, ev);
    expect(r.fontes).toBe(5);
    expect(r.independentes).toBe(3);                 // a+b contam uma; c; z; a retratada não conta
    expect(r.retratadas).toEqual(["r"]);
    expect(r.semUso).toEqual(["z"]);
    expect(r.sinais.b).toEqual(["preprint"]);
    expect(r.cobertura[0]).toMatchObject({ afirmacao: "A urina se forma só no glomérulo", semApoio: true, fontes: [] });
    const filtra = r.cobertura.find((c) => c.afirmacao.startsWith("A filtração"))!;
    expect(filtra).toMatchObject({ fontes: ["a", "b", "c"], independentes: 2, conferida: true });
    expect(r.cobertura.find((c) => c.afirmacao.startsWith("O néfron"))).toMatchObject({ independentes: 1, conferida: false });
    expect(r.resumo).toEqual({ afirmacoes: 3, conferidas: 1, deUmaFonteSo: 1, semApoio: 1 });
    expect(rigorDaPesquisa([], []).resumo).toEqual({ afirmacoes: 0, conferidas: 0, deUmaFonteSo: 0, semApoio: 0 });
  });
});
