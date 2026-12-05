/** #909 — Resposta certeira: plano B ao escrever, artigo que não abre não derruba, e a etapa no erro (só o nome). */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  planQuery: vi.fn(),
  synthesize: vi.fn(),
  retrievePapers: vi.fn(),
  resolveFullText: vi.fn(),
  assembleResults: vi.fn(),
  responderSemFontes: vi.fn(),
}));

vi.mock("@/lib/scholar/synthesize", () => ({ planQuery: m.planQuery, synthesize: m.synthesize }));
vi.mock("@/lib/scholar/retrieve", () => ({ retrievePapers: m.retrievePapers, MIN_RESULTS: 3 }));
vi.mock("@/lib/scholar/fulltext", () => ({ resolveFullText: m.resolveFullText }));
vi.mock("@/lib/scholar/assemble", () => ({ assembleResults: m.assembleResults }));
vi.mock("@/lib/scholar/semFontes", () => ({ responderSemFontes: m.responderSemFontes }));
vi.mock("@/lib/map/generateMap", () => ({ BACKBONE_SYSTEM: "", backboneFallback: () => [], classificarTopico: async () => ({}), promptBackbone: () => "" }));

import { acharArtigo, atribuirFontes, ErroEtapa, limparPlano, limparSintese, mensagemDeFalha, respostaCerteira } from "./harness-server";
import { cardsDaResposta } from "./harness";
import { verifyQuote } from "@/lib/scholar/verify";

const artigo = (id: string, comTexto = true) => ({ id, title: `regressão linear ${id}`, abstract: "", year: 2020, doi: null, url: null, ...(comTexto ? { retrievedText: { markdown: "texto" } } : {}) });

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  m.planQuery.mockReset().mockResolvedValue({ intent: "search", domain: "", queries: ["regressão linear"] });
  m.retrievePapers.mockReset().mockResolvedValue({ papers: [artigo("a"), artigo("b")] });
  m.resolveFullText.mockReset().mockImplementation(async (p: unknown) => p);
  m.synthesize.mockReset().mockResolvedValue({ answer: "ok", evidence: [{ paperId: "a", claim: "Modela y = a + bx", quote: "texto" }], gaps: { rqCards: [] } });
  // a conferência de verdade fica no assemble.test; aqui: confere quem tem quote "texto"
  m.assembleResults.mockReset().mockImplementation((_t: string, _p: unknown, raw: { evidence: { paperId: string; claim: string; quote: string }[] }) => ({ evidence: raw.evidence.filter((e) => e.quote === "texto").map((e) => ({ ...e, verified: true })) }));
  m.responderSemFontes.mockReset().mockResolvedValue({ answer: "resposta sem fontes" });
});

describe("respostaCerteira (#909)", () => {
  it("caminho normal: usa a síntese com os artigos", async () => {
    const r = await respostaCerteira("O que é regressão linear?");
    expect(m.synthesize).toHaveBeenCalledOnce();
    expect(r.artigos.map((a) => a.id)).toEqual(["a", "b"]);
    expect(r.confirmadas).toEqual([{ claim: "Modela y = a + bx", quote: "texto", paperId: "a" }]);
    expect(r.semFontes).toBeUndefined();
  });

  it("plano B: se a IA falha ao escrever, devolve a resposta sem fontes em vez do erro", async () => {
    m.synthesize.mockRejectedValue(new Error("JSON inválido"));
    const r = await respostaCerteira("O que é regressão linear?");
    expect(r.semFontes).toBe("resposta sem fontes");
    expect(r.artigos).toEqual([]);
  });

  it("plano B também quando a conferência das citações quebra", async () => {
    m.assembleResults.mockImplementation(() => { throw new Error("quebrou"); });
    expect((await respostaCerteira("O que é regressão linear?")).semFontes).toBe("resposta sem fontes");
  });

  it("um artigo que não abre não derruba os outros", async () => {
    m.resolveFullText.mockImplementation(async (p: { id: string }) => { if (p.id === "a") throw new Error("leitor caiu"); return p; });
    m.retrievePapers.mockResolvedValue({ papers: [artigo("a", false), artigo("b")] });
    const r = await respostaCerteira("O que é regressão linear?");
    expect(r.artigos.map((a) => a.id)).toEqual(["b"]);
  });

  it("se a busca de artigos quebra, vai a resposta sem fontes (não o erro)", async () => {
    m.retrievePapers.mockRejectedValue(new Error("fora do ar"));
    expect((await respostaCerteira("O que é regressão linear?")).semFontes).toBe("resposta sem fontes");
  });

  it("se a busca E a resposta sem fontes quebram, o erro sai com a etapa 'escrever'", async () => {
    m.retrievePapers.mockRejectedValue(new Error("fora do ar"));
    m.responderSemFontes.mockRejectedValue(new Error("y"));
    const e = await respostaCerteira("O que é regressão linear?").catch((x) => x);
    expect(e).toBeInstanceOf(ErroEtapa);
    expect(e.etapa).toBe("escrever");
  });

  it("se até a resposta sem fontes quebra, o erro sai com a etapa 'escrever'", async () => {
    m.synthesize.mockRejectedValue(new Error("x"));
    m.responderSemFontes.mockRejectedValue(new Error("y"));
    const e = await respostaCerteira("O que é regressão linear?").catch((x) => x);
    expect(e.etapa).toBe("escrever");
  });
});

const pai = { id: "q1", tipo: "pergunta", titulo: "O que é regressão linear?", x: 400, y: 120, num: 1 } as unknown as Parameters<typeof cardsDaResposta>[0];
/** a resposta certeira inteira até os cards — o caminho que dava 502 sem etapa em produção (03/12) */
const ateOsCards = async () => cardsDaResposta(pai, [pai], await respostaCerteira("O que é regressão linear?"), "u1");

describe("Resposta certeira com o JSON fora do formato (#909, 502 sem etapa)", () => {
  it("lacunas como objetos viram texto e a resposta continua COM fontes", async () => {
    m.synthesize.mockResolvedValue({ evidence: [{ paperId: "a", claim: "Modela y = a + bx", quote: "texto" }], gaps: { rqCards: [{ question: "E com dados não lineares?" }, { title: "Outliers" }, { nada: 1 }] } });
    const r = await respostaCerteira("O que é regressão linear?");
    expect(r.semFontes).toBeUndefined();
    expect(r.confirmadas).toHaveLength(1);
    expect(r.lacunas).toEqual(["E com dados não lineares?", "Outliers"]);
    const cards = await ateOsCards();
    expect(cards.map((c) => c.tipo)).toEqual(["confirmacao", "especulacao", "especulacao"]);
  });

  it("evidência sem claim é descartada; as outras ficam", async () => {
    m.synthesize.mockResolvedValue({ evidence: [{ paperId: "a", quote: "texto" }, { paperId: "b", claim: "Minimiza o erro quadrático", quote: "texto" }], gaps: { rqCards: [] } });
    const r = await respostaCerteira("O que é regressão linear?");
    expect(r.confirmadas.map((c) => c.claim)).toEqual(["Minimiza o erro quadrático"]);
    expect((await ateOsCards())[0].tipo).toBe("confirmacao");
  });

  it("evidence como texto: sem nada conferível, vai a resposta sem fontes (nunca o erro)", async () => {
    m.synthesize.mockResolvedValue({ evidence: "nenhuma", gaps: "sem lacunas" });
    const r = await respostaCerteira("O que é regressão linear?");
    expect(r.semFontes).toBe("resposta sem fontes");
    const cards = await ateOsCards();
    expect(cards).toHaveLength(1);
    expect(cards[0].tipo).toBe("especulacao");
  });

  it("síntese sem texto e sem nada para mostrar vai sem fontes (o board nunca fica sem resposta)", async () => {
    m.synthesize.mockResolvedValue({ answer: "", evidence: [], gaps: { rqCards: [] } });
    expect((await respostaCerteira("O que é regressão linear?")).semFontes).toBe("resposta sem fontes");
  });

  it("nenhuma citação conferida, mas com texto: vai a resposta com os ARTIGOS LIDOS, sem inventar fonte", async () => {
    m.synthesize.mockResolvedValue({ answer: "A regressão linear estima uma reta.", evidence: [{ paperId: "a", claim: "Afirma", quote: "não está no texto" }], gaps: { rqCards: [] } });
    const r = await respostaCerteira("O que é regressão linear?");
    expect(r.semFontes).toBeUndefined();
    expect(r.confirmadas).toEqual([]);
    expect(r.leitura).toEqual({ texto: "A regressão linear estima uma reta.", artigos: r.artigos });
    const cards = await ateOsCards();
    const lida = cards.find((c) => c.titulo === "Citações não conferidas")!;
    expect(lida.tipo).toBe("especulacao");
    expect(lida.corpo).toBe("A regressão linear estima uma reta.");
    expect(lida.lidos?.map((f) => f.titulo)).toEqual(["regressão linear a", "regressão linear b"]);
    expect(lida.fontes).toBeUndefined();
  });

  it("com citação conferida não aparece o card de artigos lidos", async () => {
    const cards = await ateOsCards();
    expect(cards.some((c) => c.titulo === "Citações não conferidas")).toBe(false);
  });

  it("queries como texto: a busca usa a consulta, não quebra", async () => {
    m.planQuery.mockResolvedValue({ intent: "search", domain: null, queries: "linear regression" });
    await respostaCerteira("O que é regressão linear?");
    expect(m.retrievePapers).toHaveBeenCalledWith(["linear regression"], { domain: "", minResults: 3 });
  });

  it("artigo sem título não quebra os cards", async () => {
    m.retrievePapers.mockResolvedValue({ papers: [{ ...artigo("a"), title: undefined }] });
    m.synthesize.mockResolvedValue({ evidence: [{ paperId: "a", claim: "Modela y = a + bx", quote: "texto" }], gaps: { rqCards: [] } });
    const cards = await ateOsCards();
    expect(cards[0].tipo).toBe("confirmacao");
    expect(JSON.stringify(cards[0])).toContain("Artigo sem título");
  });
});

describe("limparSintese e limparPlano (#909)", () => {
  it("aceita os nomes que os modelos usam e descarta o que não tem texto", () => {
    const s = limparSintese({ evidence: { paper_id: 7, statement: "Afirma", citação: "trecho", confidence: "HIGH" }, gaps: [{ pergunta: "P1" }, "P2", "P2", 3] });
    expect(s.evidence).toEqual([{ paperId: "7", claim: "Afirma", quote: "trecho", confidence: "high" }]);
    expect(s.gaps.rqCards).toEqual(["P1", "P2", "3"]);
  });
  it("lixo vira vazio, sem lançar", () => {
    for (const lixo of [null, undefined, "texto", 42, [], { evidence: [null, 1, "x"], gaps: null, insights: "x" }]) {
      expect(limparSintese(lixo)).toMatchObject({ evidence: [], gaps: { rqCards: [] } });
    }
  });
  it("plano sem consultas usa o tema", () => {
    expect(limparPlano(null, "tema")).toEqual({ queries: ["tema"], domain: "" });
    expect(limparPlano({ queries: [" a ", "", "a", "b"], domain: "CS/ML" }, "tema")).toEqual({ queries: ["a", "b"], domain: "CS/ML" });
  });
});

describe("menos resposta sem fonte: o código do artigo fora do formato (#909)", () => {
  const texto = (t: string) => ({ kind: "abstract", paragraphs: [{ idx: 0, text: t }] });
  const artigos = [
    { id: "https://openalex.org/W111", title: "Linear regression in practice", doi: "10.1/AbC", retrievedText: texto("Linear regression models the relationship between a dependent variable and one or more predictors.") },
    { id: "doi:10.2/zz", title: "Least squares estimation", retrievedText: texto("The least squares method minimizes the sum of squared residuals of the fitted line.") },
  ];
  it("acha o artigo pelo código sem prefixo, pelo DOI, pelo número na lista e pelo título", () => {
    expect(acharArtigo("W111", artigos)?.id).toBe(artigos[0].id);
    expect(acharArtigo("openalex:w111", artigos)?.id).toBe(artigos[0].id);
    expect(acharArtigo("https://doi.org/10.1/abc", artigos)?.id).toBe(artigos[0].id);
    expect(acharArtigo("10.2/ZZ", artigos)?.id).toBe(artigos[1].id);
    expect(acharArtigo("paper 2", artigos)?.id).toBe(artigos[1].id);
    expect(acharArtigo("1", artigos)?.id).toBe(artigos[0].id);
    expect(acharArtigo("Least squares estimation", artigos)?.id).toBe(artigos[1].id);
    expect(acharArtigo("W999", artigos)).toBeUndefined();
  });
  it("citação verdadeira com o código errado vai para o artigo certo; citação inventada continua derrubada", () => {
    const [certa, trocada, inventada] = atribuirFontes([
      { paperId: "W111", quote: "models the relationship between a dependent variable" },
      { paperId: "W111", quote: "minimizes the sum of squared residuals" },
      { paperId: "W111", quote: "regression always predicts the future perfectly" },
    ], artigos, verifyQuote as never);
    expect(certa.paperId).toBe(artigos[0].id);
    expect(trocada.paperId).toBe(artigos[1].id);
    expect(inventada.paperId).toBe(artigos[0].id);
    expect(verifyQuote(inventada.quote, artigos[0].retrievedText as never).verified).toBe(false);
  });
  it("artigo sem parágrafos não quebra a conferência", () => {
    expect(atribuirFontes([{ paperId: "x", quote: "qualquer trecho aqui" }], [{ id: "x", retrievedText: {} }], verifyQuote as never)[0].paperId).toBe("x");
  });
});

describe("mensagemDeFalha (#909)", () => {
  it("Resposta certeira diz a etapa e não fala em 'percursor'", () => {
    const t = mensagemDeFalha("resposta", "escrever");
    expect(t).toBe("A Resposta certeira não respondeu agora (etapa: escrever a resposta) — tente de novo.");
    expect(t).not.toMatch(/percursor/i);
  });
  it("sem etapa conhecida, sem o parêntese", () => {
    expect(mensagemDeFalha("resposta", null)).toBe("A Resposta certeira não respondeu agora — tente de novo.");
  });
  it("as etapas novas depois da IA também têm nome", () => {
    expect(mensagemDeFalha("resposta", "montar")).toContain("(etapa: montar os cards)");
    expect(mensagemDeFalha("resposta", "salvar")).toContain("(etapa: salvar no board)");
  });
  it("Gerar percurso tem a sua própria mensagem", () => {
    expect(mensagemDeFalha("percurso", null)).toBe("Não deu para gerar o percurso agora — tente de novo.");
  });
});
