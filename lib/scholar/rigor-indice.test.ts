import { describe, expect, it } from "vitest";
import { buscarAfirmacoes, conflitos, fichasDasFontes, indiceDeAfirmacoes, manifestoDaPesquisa, ondeEsta, somaDe, textoParaSoma } from "./rigor-indice";
import type { EvidenceRecord, Paper } from "./types";

const p = (id: string, title: string, authors: string[], extra: Partial<Paper> = {}): Paper => ({ id, title, authors, openAccess: true, sources: ["crossref"], doi: `10.1000/${id}`, venue: "Revista", ...extra });
const e = (paperId: string, claim: string, extra: Partial<EvidenceRecord> = {}): EvidenceRecord => ({ paperId, claim, quote: "trecho do texto", confidence: "high", verified: true, fullTextAvailable: true, ...extra });
const REFS = [p("a", "Estudo A", ["Silva, A."], { citationCount: 40 }), p("b", "Estudo B", ["Okafor, M."]), p("r", "RETRACTED: Estudo R", ["Falso, F."]), p("c", "Estudo C", ["Lima, C."], { citationCount: 0 })];

describe("rigor: índice, conflitos, fichas e manifesto", () => {
  it("índice junta as provas por afirmação, diz onde está o trecho e deixa a retratada de fora", () => {
    const i = indiceDeAfirmacoes(REFS, [e("a", "O  café reduz a sonolência.", { locator: { kind: "pdf", page: 3, paragraph: 1 } }), e("b", "O café reduz a sonolência.", { verified: false }), e("r", "A urina é azul.")]);
    expect(i).toHaveLength(2);
    expect(i[0].provas.map((x) => x.paperId)).toEqual(["a", "b"]);
    expect(i[0].provas[0].onde).toBe("página 3, parágrafo 2");
    expect(i[0].conferida).toBe(true);
    expect(i[1]).toMatchObject({ provas: [], conferida: false });
    expect(ondeEsta({ kind: "abstract" })).toBe("resumo");
    expect(ondeEsta()).toBe("");
  });

  it("busca: todas as palavras do pedido, sem acento, também dentro do trecho", () => {
    const i = indiceDeAfirmacoes(REFS, [e("a", "O café reduz a sonolência."), e("b", "A filtração acontece por pressão.", { quote: "no glomérulo" })]);
    expect(buscarAfirmacoes(i, "sonolencia cafe").map((x) => x.texto)).toEqual(["O café reduz a sonolência."]);
    expect(buscarAfirmacoes(i, "glomerulo")).toHaveLength(1);
    expect(buscarAfirmacoes(i, "cafe pressao")).toHaveLength(0);
    expect(buscarAfirmacoes(i, "  ")).toHaveLength(2);
  });

  it("conflitos: negação e sentido oposto sobre o mesmo assunto; concordâncias e assuntos diferentes não entram", () => {
    const ev = [
      e("a", "O café aumenta a pressão arterial em adultos."), e("b", "O café reduz a pressão arterial em adultos."),
      e("c", "O exercício melhora o sono."), e("a", "O exercício não melhora o sono."),
      e("b", "O café não reduz a pressão arterial em adultos."),
      e("c", "A filtração acontece no glomérulo."),
    ];
    const c = conflitos(REFS, ev);
    const par = (x: string, y: string) => c.find((k) => (k.a === x && k.b === y) || (k.a === y && k.b === x));
    expect(par("O café aumenta a pressão arterial em adultos.", "O café reduz a pressão arterial em adultos.")?.motivo).toBe("sentido_oposto");
    expect(par("O exercício melhora o sono.", "O exercício não melhora o sono.")?.motivo).toBe("negacao");
    expect(par("O café reduz a pressão arterial em adultos.", "O café não reduz a pressão arterial em adultos.")?.motivo).toBe("negacao");
    // "aumenta" e "não reduz" concordam
    expect(par("O café aumenta a pressão arterial em adultos.", "O café não reduz a pressão arterial em adultos.")).toBeUndefined();
    expect(c.every((k) => !k.a.includes("filtração") && !k.b.includes("filtração"))).toBe(true);
    // afirmação só de fonte retratada não entra em conflito
    expect(conflitos(REFS, [e("r", "O café aumenta a pressão arterial em adultos."), e("b", "O café reduz a pressão arterial em adultos.")])).toEqual([]);
  });

  it("fichas: citações só quando o catálogo informou, e a fonte mais usada primeiro", () => {
    const f = fichasDasFontes(REFS, [e("b", "X é assim."), e("b", "Y é assado.", { verified: false }), e("a", "X é assim.")]);
    expect(f[0]).toMatchObject({ id: "b", afirmacoes: 2, conferidas: 1, citacoes: undefined });
    expect(f.find((x) => x.id === "a")?.citacoes).toBe(40);
    expect(f.find((x) => x.id === "c")).toMatchObject({ citacoes: 0, afirmacoes: 0, temTexto: false });
    expect(f.find((x) => x.id === "r")?.sinais).toContain("retratada");
  });

  it("manifesto: ordem estável e soma que não depende da data nem da ordem de chegada", async () => {
    const ev = [e("a", "B vem depois."), e("b", "A vem antes.")];
    const m1 = manifestoDaPesquisa({ pergunta: " o que é? ", references: REFS, evidence: ev }, "2026-12-31T00:00:00Z");
    const m2 = manifestoDaPesquisa({ pergunta: "o que é?", references: [...REFS].reverse(), evidence: [...ev].reverse() }, "2027-01-01T00:00:00Z");
    expect(m1.afirmacoes.map((a) => a.texto)).toEqual(["A vem antes.", "B vem depois."]);
    expect(m1.contagem).toEqual({ fontes: 4, afirmacoes: 2, conferidas: 2 });
    expect(m1.fontes.find((f) => f.id === "r")?.retratada).toBe(true);
    const s1 = await somaDe(textoParaSoma(m1));
    expect(s1).toMatch(/^[0-9a-f]{64}$/);
    expect(await somaDe(textoParaSoma(m2))).toBe(s1);
    expect(await somaDe(textoParaSoma(manifestoDaPesquisa({ pergunta: "o que é?", references: REFS, evidence: ev.slice(0, 1) }, "x")))).not.toBe(s1);
  });
});
