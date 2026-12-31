import { describe, expect, it } from "vitest";
import { manifestoDaPesquisa, somaDe, textoParaSoma } from "./rigor-indice";
import { compararRegistros, conferirSoma, lerRegistro, resumoDaComparacao } from "./registroRecebido";
import type { EvidenceRecord, Paper } from "./types";

const p = (id: string, title: string, extra: Partial<Paper> = {}): Paper => ({ id, title, authors: ["Silva, Ana"], year: 2021, openAccess: true, sources: ["openalex", "crossref"], ...extra });
const e = (paperId: string, claim: string, verified = true): EvidenceRecord => ({ paperId, claim, quote: "q", locator: { kind: "pdf", page: 4 }, confidence: "high", verified, fullTextAvailable: true });
const REFS = [p("a", "Filtração renal", { doi: "10.1/a", url: "https://exemplo.org/a" }), p("b", "Reabsorção tubular", { year: undefined }), p("r", "RETRACTED: Urina", { doi: "10.1/r" })];
const EV = [e("a", "O rim filtra por pressão."), e("b", "O túbulo reabsorve sódio.", false)];
const arquivo = async (refs = REFS, ev = EV, pergunta = "Como o rim filtra?") => { const m = manifestoDaPesquisa({ pergunta, references: refs, evidence: ev }, "2026-12-31T00:00:00.000Z"); return { m, texto: JSON.stringify({ ...m, soma: await somaDe(textoParaSoma(m)) }, null, 2) }; };

describe("registro de pesquisa recebido", () => {
  it("lê o arquivo que a própria Zaeon baixa e a soma refeita confere, com campo opcional ausente", async () => {
    const { m, texto } = await arquivo(), l = lerRegistro(texto);
    expect(l.ok).toBe(true); if (!l.ok) return;
    expect(l.manifesto).toEqual(m); expect(textoParaSoma(l.manifesto)).toBe(textoParaSoma(m)); expect(await conferirSoma(l.manifesto, l.somaDeclarada)).toBe("confere");
  });
  it("acusa conteúdo alterado, arquivo sem soma, e recusa o que não é registro", async () => {
    const { texto } = await arquivo(), mexido = lerRegistro(texto.replace("O rim filtra por pressão.", "O rim filtra por osmose."));
    expect(mexido.ok && (await conferirSoma(mexido.manifesto, mexido.somaDeclarada))).toBe("alterado");
    const o = JSON.parse(texto); delete o.soma; const sem = lerRegistro(JSON.stringify(o)); expect(sem.ok && sem.somaDeclarada).toBeNull(); expect(sem.ok && (await conferirSoma(sem.manifesto, sem.somaDeclarada))).toBe("sem_soma");
    expect(lerRegistro("")).toEqual({ ok: false, erro: "O arquivo está vazio." }); expect(lerRegistro("{não é json")).toEqual({ ok: false, erro: "O arquivo não é um JSON válido." });
    expect(lerRegistro('{"versao":2,"fontes":[],"afirmacoes":[]}')).toEqual({ ok: false, erro: "Este arquivo não é um registro de pesquisa da Zaeon (versão 1)." }); expect(lerRegistro("[1,2]").ok).toBe(false);
  });
  it("só deixa entrar campo conhecido, corta tamanho e joga fora endereço que não é http", () => {
    const l = lerRegistro(JSON.stringify({ versao: 1, pergunta: "x".repeat(5000), feitoEm: "2026", extra: "fora", fontes: [{ id: "a", titulo: "T", url: "javascript:alert(1)", catalogos: ["x", 3], retratada: "sim", script: "<b>" }, { titulo: "sem id" }, "lixo"], afirmacoes: [{ texto: "A", provas: [{ fonte: "a", onde: "p. 1", conferida: 1 }, null] }, { provas: [] }], contagem: { fontes: "2" }, soma: "ZZ" }));
    expect(l.ok).toBe(true); if (!l.ok) return;
    expect(l.manifesto.pergunta).toHaveLength(2000); expect(l.manifesto.fontes).toEqual([{ id: "a", titulo: "T", ano: undefined, doi: undefined, url: undefined, catalogos: ["x"], retratada: false }]);
    expect(l.manifesto.afirmacoes).toEqual([{ texto: "A", provas: [{ fonte: "a", onde: "p. 1", conferida: false }, { fonte: "", onde: "", conferida: false }] }]); expect(l.manifesto.contagem).toEqual({ fontes: 0, afirmacoes: 0, conferidas: 0 }); expect(l.somaDeclarada).toBeNull(); expect("extra" in l.manifesto).toBe(false);
  });
  it("compara com a pesquisa aberta: fonte casa por DOI ou por título, afirmação por texto sem acento", async () => {
    const la = (await arquivo()).m;
    const aqui = manifestoDaPesquisa({ pergunta: "como o rim filtra", references: [p("outro-id", "Renal filtration (versão final)", { doi: "https://doi.org/10.1/A" }), p("b2", "Reabsorcao  tubular"), p("n", "Fonte nova", { year: 2024 })], evidence: [e("outro-id", "o rim filtra por pressao"), e("n", "Afirmação nova.")] }, "2027-01-01T00:00:00.000Z");
    const c = compararRegistros(la, aqui);
    expect(c).toEqual({ mesmaPergunta: true, fontes: { soLa: ["RETRACTED: Urina (2021)"], soAqui: ["Fonte nova (2024)"], comuns: 2 }, afirmacoes: { soLa: ["O túbulo reabsorve sódio."], soAqui: ["Afirmação nova."], comuns: 1 }, retratadasLa: ["RETRACTED: Urina"], contagemBate: true });
    expect(resumoDaComparacao(c)).toBe("Em comum: 2 fontes e 1 afirmação. Só no registro: 1 fonte e 1 afirmação. Só aqui: 1 fonte e 1 afirmação.");
    expect(resumoDaComparacao(compararRegistros(la, la))).toBe("Mesmas 3 fontes e mesmas 2 afirmações desta pesquisa.");
    expect(compararRegistros({ ...la, contagem: { ...la.contagem, fontes: 9 } }, la).contagemBate).toBe(false);
  });
});
