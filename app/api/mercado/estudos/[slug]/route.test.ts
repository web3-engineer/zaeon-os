/** Estudo revisado vira curso · GET /api/mercado/estudos/[slug]: a prévia sem login; o resto só pra quem comprou. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const m = vi.hoisted(() => ({ uid: null as string | null, ler: vi.fn(), guard: vi.fn() }));
vi.mock("@/lib/studio/auth", () => ({ studioUid: async () => m.uid }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: (...a: unknown[]) => m.guard(...a) }));
vi.mock("@/src/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/mercado/cursoEstudo", () => ({ cursoEstudoParaLeitor: (...a: unknown[]) => m.ler(...a) }));

import { GET } from "./route";

const ctx = (slug = "fisica-x7k2") => ({ params: { slug } });
const req = () => new Request("http://x/api/mercado/estudos/fisica-x7k2");
const ligar = () => { for (const k of ["MARKETPLACE_DEVNET", "QUEST_PROVA", "PUBLICAR_VERIFICADO", "MENSAGENS", "ESTUDO_ARTEFATO", "ESTUDO_CURSO"]) vi.stubEnv(k, "1"); };
const PREVIA = { slug: "fisica-x7k2", titulo: "Física", resumo: "r", autor: "Ana", precoUsd: 9, arvore: [], licoes: 2, arquivos: 3 };

beforeEach(() => { m.uid = null; m.ler.mockReset(); m.guard.mockReset(); m.guard.mockResolvedValue({ ok: true }); ligar(); });
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/mercado/estudos/[slug]", () => {
  it("flag do curso do estudo (ou o marketplace) desligada → 404 sem ler nada", async () => {
    vi.stubEnv("ESTUDO_CURSO", "0");
    expect((await GET(req(), ctx())).status).toBe(404);
    ligar(); vi.stubEnv("MARKETPLACE_DEVNET", "0");
    expect((await GET(req(), ctx())).status).toBe(404);
    expect(m.ler).not.toHaveBeenCalled();
  });
  it("sem login → a prévia (o objeto sem ok), com userId null", async () => {
    m.ler.mockResolvedValue({ ok: true, prévia: PREVIA, acesso: "nao" });
    const r = await GET(req(), ctx());
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ prévia: PREVIA, acesso: "nao" });
    expect(m.ler.mock.calls[0].slice(1)).toEqual([null, "fisica-x7k2"]);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
  });
  it("logado: o userId vem da sessão", async () => {
    m.uid = "a".repeat(24);
    m.ler.mockResolvedValue({ ok: true, prévia: PREVIA, acesso: "comprou", arquivos: [], provas: {} });
    expect((await (await GET(req(), ctx())).json()).acesso).toBe("comprou");
    expect(m.ler.mock.calls[0][1]).toBe("a".repeat(24));
  });
  it("não existe / retirado pra quem não comprou → 404; slug ruim → 404 sem ler", async () => {
    m.ler.mockResolvedValue({ ok: false });
    expect((await GET(req(), ctx())).status).toBe(404);
    m.ler.mockReset();
    expect((await GET(req(), ctx("../X"))).status).toBe(404);
    expect(m.ler).not.toHaveBeenCalled();
  });
  it("banco fora do ar → 503", async () => {
    m.ler.mockRejectedValue(new Error("fora"));
    expect((await GET(req(), ctx())).status).toBe(503);
  });
  it("limite de pedidos (a prévia é pública) → a resposta do guard, sem ler nada", async () => {
    m.guard.mockResolvedValue({ ok: false, response: new Response("devagar", { status: 429 }) });
    const r = await GET(req(), ctx());
    expect(r.status).toBe(429);
    expect(m.guard.mock.calls[0].slice(1)).toEqual(["mercado-estudo-previa", "ai-light"]);
    expect(m.ler).not.toHaveBeenCalled();
  });
});
