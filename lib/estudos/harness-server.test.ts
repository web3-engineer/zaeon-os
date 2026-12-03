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

import { ErroEtapa, mensagemDeFalha, respostaCerteira } from "./harness-server";

const artigo = (id: string, comTexto = true) => ({ id, title: `regressão linear ${id}`, abstract: "", year: 2020, doi: null, url: null, ...(comTexto ? { retrievedText: { markdown: "texto" } } : {}) });

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  m.planQuery.mockReset().mockResolvedValue({ intent: "search", domain: "", queries: ["regressão linear"] });
  m.retrievePapers.mockReset().mockResolvedValue({ papers: [artigo("a"), artigo("b")] });
  m.resolveFullText.mockReset().mockImplementation(async (p: unknown) => p);
  m.synthesize.mockReset().mockResolvedValue({ evidence: [], gaps: { rqCards: [] } });
  m.assembleResults.mockReset().mockReturnValue({ evidence: [] });
  m.responderSemFontes.mockReset().mockResolvedValue({ answer: "resposta sem fontes" });
});

describe("respostaCerteira (#909)", () => {
  it("caminho normal: usa a síntese com os artigos", async () => {
    const r = await respostaCerteira("O que é regressão linear?");
    expect(m.synthesize).toHaveBeenCalledOnce();
    expect(r.artigos.map((a) => a.id)).toEqual(["a", "b"]);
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

  it("se a busca de artigos quebra, o erro sai com a etapa 'buscar'", async () => {
    m.retrievePapers.mockRejectedValue(new Error("fora do ar"));
    const e = await respostaCerteira("O que é regressão linear?").catch((x) => x);
    expect(e).toBeInstanceOf(ErroEtapa);
    expect(e.etapa).toBe("buscar");
  });

  it("se até a resposta sem fontes quebra, o erro sai com a etapa 'escrever'", async () => {
    m.synthesize.mockRejectedValue(new Error("x"));
    m.responderSemFontes.mockRejectedValue(new Error("y"));
    const e = await respostaCerteira("O que é regressão linear?").catch((x) => x);
    expect(e.etapa).toBe("escrever");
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
  it("Gerar percurso tem a sua própria mensagem", () => {
    expect(mensagemDeFalha("percurso", null)).toBe("Não deu para gerar o percurso agora — tente de novo.");
  });
});
