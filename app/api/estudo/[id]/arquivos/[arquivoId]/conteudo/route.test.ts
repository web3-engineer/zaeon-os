import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, conteudo: vi.fn(), ler: vi.fn() }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/src/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({}), conteudoDoArquivo: (...a: any[]) => m.conteudo(...a) }));
vi.mock("@/lib/studio/storage", () => ({ readStudioFile: (...a: any[]) => m.ler(...a), sanitizeId: (s: string) => String(s).replace(/[^a-zA-Z0-9_-]/g, "") }));
beforeEach(() => { m.userId = "u1"; m.conteudo.mockReset(); m.ler.mockReset(); process.env.ESTUDO_ARTEFATO = "1"; });
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; });

import { GET } from "./route";

const req = (qs = "") => new Request(`http://x/api/estudo/e1/arquivos/a1/conteudo${qs}`);
const ctx = { params: { id: "e1", arquivoId: "a1" } };
const ARQ = { id: "a1", estudoId: "e1", autorId: "dono" };
const studio = (o: object = {}) => ({ ok: true, tipo: "studio", arquivo: ARQ, artefato: { id: "art1", ownerId: "dono", kind: "diagram", title: "Suturas", status: "done", mime: "text/html", storageRef: "html", meta: { a: 1 }, ...o } });

describe("GET /api/estudo/[id]/arquivos/[arquivoId]/conteudo", () => {
  it("flag off = 404 sem ler nada; sem sessão = 401", async () => {
    delete process.env.ESTUDO_ARTEFATO;
    expect((await GET(req(), ctx)).status).toBe(404);
    process.env.ESTUDO_ARTEFATO = "1"; m.userId = null;
    expect((await GET(req(), ctx)).status).toBe(401);
    expect(m.conteudo).not.toHaveBeenCalled();
  });
  it("membro lê o artefato do Studio (userId da sessão); sem o ownerId nem o storageRef cru", async () => {
    m.conteudo.mockResolvedValue(studio());
    const r = await GET(req(), ctx);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ tipo: "studio", kind: "diagram", titulo: "Suturas", status: "done", temArquivo: true, meta: { a: 1 } });
    expect(m.conteudo.mock.calls[0].slice(1)).toEqual(["e1", "u1", "a1"]);
  });
  it("estranho / arquivo de outro estudo = 404 (o repositório diz nao_existe)", async () => {
    m.conteudo.mockResolvedValue({ ok: false, motivo: "nao_existe" });
    expect((await GET(req(), ctx)).status).toBe(404);
    expect((await GET(req("?arquivo=1"), ctx)).status).toBe(404);
    expect(m.ler).not.toHaveBeenCalled();
  });
  it("trabalho da pesquisa: título e seções, só para ler", async () => {
    m.conteudo.mockResolvedValue({ ok: true, tipo: "research", arquivo: ARQ, trabalho: { id: "w1", titulo: "TCC", secoes: [{ id: "s1", titulo: "Intro", corpo: "Oi" }] } });
    expect(await (await GET(req(), ctx)).json()).toEqual({ tipo: "research", titulo: "TCC", secoes: [{ id: "s1", titulo: "Intro", corpo: "Oi" }] });
    expect((await GET(req("?arquivo=1"), ctx)).status).toBe(404);
  });
  it("?arquivo=1: o binário do artefato; o HTML do diagrama sai em sandbox", async () => {
    m.conteudo.mockResolvedValue(studio());
    m.ler.mockResolvedValue(Buffer.from("<html></html>"));
    const r = await GET(req("?arquivo=1"), ctx);
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(r.headers.get("Content-Security-Policy")).toMatch(/^sandbox/);
    expect(m.ler).toHaveBeenCalledWith("art1", "html");
    m.conteudo.mockResolvedValue(studio({ kind: "image", mime: "image/png", storageRef: "png" }));
    const img = await GET(req("?arquivo=1"), ctx);
    expect(img.headers.get("Content-Type")).toBe("image/png");
    expect(img.headers.get("Content-Security-Policy")).toMatch(/^sandbox;/);
    m.conteudo.mockResolvedValue(studio({ storageRef: null }));
    expect((await GET(req("?arquivo=1"), ctx)).status).toBe(404);
    m.ler.mockRejectedValue(new Error("x"));
    m.conteudo.mockResolvedValue(studio());
    expect((await GET(req("?arquivo=1"), ctx)).status).toBe(404);
  });
  it("?beat=: a narração de um beat da aula", async () => {
    m.conteudo.mockResolvedValue(studio({ kind: "aula", storageRef: null, mime: null, meta: { aula: {}, tempos: { b1: { audio: "mp3" } } } }));
    m.ler.mockResolvedValue(Buffer.from("x"));
    const r = await GET(req("?beat=b1"), ctx);
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(m.ler).toHaveBeenCalledWith("art1-b1", "mp3");
    expect((await GET(req("?beat=b2"), ctx)).status).toBe(404);
    m.conteudo.mockResolvedValue(studio());
    expect((await GET(req("?beat=b1"), ctx)).status).toBe(404);
  });
});
