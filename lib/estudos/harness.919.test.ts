/** #919 PR 2 — Resposta certeira: as etapas de verdade (itens 9 e 14), artigo antes de apostila e o título que responde (item 13). */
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

import { artigosPrimeiro, pesoDeArtigo, respostaCerteira, respostaCurta } from "./harness-server";
import { cardsDaResposta, type RespostaCerteira } from "./harness";
import { etapasDoCard, lerEmPartes, lerLinha, nomeDaEtapa, type LinhaGerar, type Progresso } from "./progresso";
import type { CardEstudo } from "./board";

const artigo = (id: string, extra: Record<string, unknown> = {}) => ({ id, title: `fotossíntese ${id}`, abstract: "", year: 2020, doi: null, url: null, retrievedText: { markdown: "texto" }, ...extra });
const RESPOSTA = "Sim, a fotossíntese produz oxigênio a partir da quebra da água. Ela acontece nos cloroplastos.";

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  m.planQuery.mockReset().mockResolvedValue({ intent: "search", domain: "", queries: ["fotossíntese"] });
  m.retrievePapers.mockReset().mockResolvedValue({ papers: [artigo("a"), artigo("b")] });
  m.resolveFullText.mockReset().mockImplementation(async (p: unknown) => p);
  m.synthesize.mockReset().mockResolvedValue({ answer: RESPOSTA, evidence: [{ paperId: "a", claim: "O oxigênio vem da água", quote: "texto" }], gaps: { rqCards: [] } });
  m.assembleResults.mockReset().mockImplementation((_t: string, _p: unknown, raw: { evidence: { paperId: string; claim: string; quote: string }[] }) => ({ evidence: raw.evidence.filter((e) => e.quote === "texto").map((e) => ({ ...e, verified: true })) }));
  m.responderSemFontes.mockReset().mockResolvedValue({ answer: "resposta sem fontes" });
});

describe("as etapas de verdade da Resposta certeira (itens 9 e 14)", () => {
  it("avisa planejar → buscar → ler (com quantos artigos) → escrever, na ordem em que acontecem", async () => {
    const vistas: Progresso[] = [];
    await respostaCerteira("A fotossíntese produz oxigênio?", (p) => vistas.push(p));
    expect(vistas).toEqual([{ etapa: "planejar" }, { etapa: "buscar" }, { etapa: "ler", artigos: 2 }, { etapa: "escrever" }]);
  });

  it("cada etapa é avisada ANTES de acontecer (não é etapa de mentira por tempo)", async () => {
    const vistas: string[] = [];
    m.planQuery.mockImplementation(async () => { vistas.push("planQuery rodou"); return { queries: ["x"] }; });
    m.retrievePapers.mockImplementation(async () => { vistas.push("busca rodou"); return { papers: [artigo("a")] }; });
    m.resolveFullText.mockImplementation(async (p: unknown) => { vistas.push("artigo aberto"); return p; });
    m.synthesize.mockImplementation(async () => { vistas.push("síntese rodou"); return { answer: RESPOSTA, evidence: [{ paperId: "a", claim: "c", quote: "texto" }], gaps: { rqCards: [] } }; });
    await respostaCerteira("tema de teste", (p) => vistas.push(p.etapa));
    expect(vistas).toEqual(["planejar", "planQuery rodou", "buscar", "busca rodou", "ler", "artigo aberto", "escrever", "síntese rodou"]);
  });

  it("busca fora do ar: pula o 'ler' e vai direto para escrever (sem fontes)", async () => {
    m.retrievePapers.mockRejectedValue(new Error("bases fora do ar"));
    const vistas: Progresso[] = [];
    const r = await respostaCerteira("A fotossíntese produz oxigênio?", (p) => vistas.push(p));
    expect(r.semFontes).toBe("resposta sem fontes");
    expect(vistas.map((p) => p.etapa)).toEqual(["planejar", "buscar", "escrever"]);
  });

  it("sem quem avise (a chamada de antes), continua funcionando", async () => {
    const r = await respostaCerteira("A fotossíntese produz oxigênio?");
    expect(r.confirmadas).toHaveLength(1);
  });
});

describe("artigo antes de apostila (item 13)", () => {
  it("revista, DOI e citações pesam; apostila, notas de aula e slides vão para o fim", () => {
    expect(pesoDeArtigo({ title: "Photosynthesis review", venue: "Nature Plants", doi: "10.1/x", citationCount: 40 })).toBe(5);
    expect(pesoDeArtigo({ title: "Apostila de Biologia — fotossíntese", venue: "Repositório da escola" })).toBeLessThan(0);
    expect(pesoDeArtigo({ title: "Lecture notes: plant physiology", doi: "10.1/y" })).toBeLessThan(0);
    expect(pesoDeArtigo({ title: "Ensaios sobre slideshows" })).toBe(0); // "slides" só como palavra inteira
  });

  it("ordena com o artigo de revista primeiro e mantém a ordem da busca no empate", () => {
    const achados = [
      { id: "apostila", title: "Apostila de fotossíntese", venue: "Moodle" },
      { id: "sem-nada-1", title: "Fotossíntese 1" },
      { id: "revista", title: "Oxygen evolution", venue: "Plant Cell", doi: "10.1/z" },
      { id: "sem-nada-2", title: "Fotossíntese 2" },
    ];
    expect(artigosPrimeiro(achados).map((a) => a.id)).toEqual(["revista", "sem-nada-1", "sem-nada-2", "apostila"]);
  });

  it("a Resposta certeira lê primeiro os artigos de revista, e a apostila fica de fora quando há 4 melhores", async () => {
    m.retrievePapers.mockResolvedValue({ papers: [
      artigo("apostila", { title: "Apostila de fotossíntese" }),
      artigo("r1", { venue: "Plant Cell", doi: "10.1/1" }), artigo("r2", { venue: "Nature", doi: "10.1/2" }),
      artigo("r3", { venue: "Science", doi: "10.1/3" }), artigo("r4", { venue: "PNAS", doi: "10.1/4" }),
    ] });
    m.synthesize.mockResolvedValue({ answer: RESPOSTA, evidence: [{ paperId: "r1", claim: "c", quote: "texto" }], gaps: { rqCards: [] } });
    const r = await respostaCerteira("A fotossíntese produz oxigênio?");
    expect(r.artigos.map((a) => a.id)).toEqual(["r1", "r2", "r3", "r4"]);
  });

  it("no card, as fontes seguem a ordem dos artigos (revista antes de apostila)", () => {
    const pai: CardEstudo = { id: "e1", tipo: "estudo", x: 0, y: 0, w: 260, titulo: "A fotossíntese produz oxigênio?" };
    const r: RespostaCerteira = {
      artigos: [{ id: "rev", title: "Artigo de revista" }, { id: "ap", title: "Apostila" }],
      confirmadas: [{ claim: "O oxigênio vem da água", quote: "q1", paperId: "ap" }, { claim: "O oxigênio vem da água", quote: "q2", paperId: "rev" }],
      derrubadas: [], lacunas: [],
    };
    const [c] = cardsDaResposta(pai, [pai], r);
    expect(c.fontes?.map((f) => f.titulo)).toEqual(["Artigo de revista", "Apostila"]);
  });
});

describe("o título que responde (item 13)", () => {
  it("a resposta curta é a 1ª frase, sem passar de 180 letras", () => {
    expect(respostaCurta(RESPOSTA)).toBe("Sim, a fotossíntese produz oxigênio a partir da quebra da água.");
    expect(respostaCurta("ok")).toBe("");
    const longa = respostaCurta(`Sim, ${"a fotossíntese produz oxigênio ".repeat(10)}e muito mais.`);
    expect(longa.length).toBeLessThanOrEqual(180);
    expect(longa.endsWith("…")).toBe(true);
  });

  it("a Resposta certeira manda a resposta curta junto, só quando há citação conferida", async () => {
    expect((await respostaCerteira("A fotossíntese produz oxigênio?")).resumo).toBe("Sim, a fotossíntese produz oxigênio a partir da quebra da água.");
    m.synthesize.mockResolvedValue({ answer: RESPOSTA, evidence: [{ paperId: "a", claim: "c", quote: "inventada" }], gaps: { rqCards: [] } });
    expect((await respostaCerteira("A fotossíntese produz oxigênio?")).resumo).toBeUndefined();
  });

  it("a 1ª confirmação ganha a resposta no título; o corpo diz o que o artigo comprova (“Conferido no artigo: …”) e traz o trecho", () => {
    const pai: CardEstudo = { id: "e1", tipo: "estudo", x: 0, y: 0, w: 260, titulo: "A fotossíntese produz oxigênio?" };
    const r: RespostaCerteira = {
      artigos: [{ id: "a", title: "Artigo A" }, { id: "b", title: "Artigo B" }],
      confirmadas: [{ claim: "O oxigênio vem da água", quote: "a água é quebrada", paperId: "a" }, { claim: "Acontece no cloroplasto", quote: "no cloroplasto", paperId: "b" }],
      derrubadas: [], lacunas: [], resumo: "Sim, a fotossíntese produz oxigênio a partir da quebra da água.",
    };
    const [c1, c2] = cardsDaResposta(pai, [pai], r);
    expect(c1.titulo).toBe("Sim, a fotossíntese produz oxigênio a partir da quebra da água.");
    expect(c1.corpo).toBe("Conferido no artigo: O oxigênio vem da água\n\n“a água é quebrada”");
    expect(c2.titulo).toBe("Acontece no cloroplasto");
    expect(c2.corpo).toBe("“no cloroplasto”");
  });

  it("sem resposta curta, o card é igual a antes", () => {
    const pai: CardEstudo = { id: "e1", tipo: "estudo", x: 0, y: 0, w: 260, titulo: "tema" };
    const [c] = cardsDaResposta(pai, [pai], { artigos: [{ id: "a", title: "A" }], confirmadas: [{ claim: "Afirmação", quote: "trecho", paperId: "a" }], derrubadas: [], lacunas: [] });
    expect(c.titulo).toBe("Afirmação");
    expect(c.corpo).toBe("“trecho”");
  });
});

describe("as linhas da resposta em partes", () => {
  it("nome de cada etapa no card", () => {
    expect(nomeDaEtapa({ etapa: "planejar" })).toBe("planejando a busca");
    expect(nomeDaEtapa({ etapa: "ler", artigos: 4 })).toBe("lendo 4 artigos");
    expect(nomeDaEtapa({ etapa: "ler", artigos: 1 })).toBe("lendo 1 artigo");
    expect(etapasDoCard([{ etapa: "planejar" }, { etapa: "buscar" }, { etapa: "ler", artigos: 4 }])).toEqual([
      { nome: "planejando a busca", feita: true }, { nome: "buscando artigos", feita: true }, { nome: "lendo 4 artigos", feita: false },
    ]);
  });

  it("lê só as linhas conhecidas; lixo vira null", () => {
    expect(lerLinha('{"tipo":"etapa","etapa":"ler","artigos":3}')).toEqual({ tipo: "etapa", etapa: "ler", artigos: 3 });
    expect(lerLinha('{"tipo":"etapa","etapa":"hackear"}')).toBeNull();
    expect(lerLinha("não é json")).toBeNull();
    expect(lerLinha('{"tipo":"erro","etapa":"buscar"}')).toEqual({ tipo: "erro", error: "Não deu agora — tente de novo.", etapa: "buscar" });
  });

  it("junta linhas cortadas no meio entre um pedaço e outro", async () => {
    const enc = new TextEncoder();
    const pedacos = ['{"tipo":"etapa","eta', 'pa":"planejar"}\n{"tipo":"etapa","etapa":"buscar"}\n{"tipo":"fim","bo', 'ard":{"id":"b"},"criados":2}'];
    const corpo = new ReadableStream<Uint8Array>({ start(c) { for (const p of pedacos) c.enqueue(enc.encode(p)); c.close(); } });
    const lidas: LinhaGerar[] = [];
    await lerEmPartes(corpo, (l) => lidas.push(l));
    expect(lidas).toEqual([{ tipo: "etapa", etapa: "planejar" }, { tipo: "etapa", etapa: "buscar" }, { tipo: "fim", board: { id: "b" }, criados: 2 }]);
  });
});
