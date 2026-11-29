import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, s: {} as Record<string, any>, c: {} as Record<string, any> }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/src/lib/prisma", () => ({ prisma: { user: { findMany: async () => [{ id: "p1", name: "Ana" }] } } }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({}), ...Object.fromEntries(["papelNoEstudo","criarEstudo","listarEstudos","lerEstudo","salvarArvore","criarArquivo","moverArquivo","renomearArquivo","apagarArquivo","apagarEstudo"].map((k) => [k, (...a: any[]) => m.s[k](...a)])) }));
vi.mock("@/lib/estudo/convites", () => Object.fromEntries(["criarConviteEstudo","responderConviteEstudo","removerMembro","conviteDoUsuario"].map((k) => [k, (...a: any[]) => m.c[k](...a)])));
beforeEach(() => { m.userId = "u1"; m.s = {}; m.c = {}; process.env.ESTUDO_ARTEFATO = "1"; });
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; });
const req = (method: string, body?: unknown, qs = "") => new Request("http://x/api/estudo" + qs, { method, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = { params: { id: "e1" } };

import { GET, POST } from "./route";

describe("/api/estudo", () => {
  it("flag off: 404 e nada é chamado", async () => {
    delete process.env.ESTUDO_ARTEFATO; m.s.listarEstudos = vi.fn();
    expect((await GET(req("GET"))).status).toBe(404);
    expect((await POST(req("POST", { titulo: "x" }))).status).toBe(404);
    expect(m.s.listarEstudos).not.toHaveBeenCalled();
  });
  it("sem sessão: 401", async () => {
    m.userId = null;
    expect((await GET(req("GET"))).status).toBe(401);
    expect((await POST(req("POST", {}))).status).toBe(401);
  });
  it("GET lista { estudos } do userId da sessão", async () => {
    m.s.listarEstudos = vi.fn(async () => [{ id: "e1" }]);
    expect(await (await GET(req("GET"))).json()).toEqual({ estudos: [{ id: "e1" }] });
    expect(m.s.listarEstudos.mock.calls[0][1]).toBe("u1");
  });
  it("POST cria com o dono da sessão (arvore opcional = [])", async () => {
    m.s.criarEstudo = vi.fn(async () => ({ id: "e9", rev: 0 }));
    const r = await POST(req("POST", { titulo: "Java", ownerId: "hacker" }));
    expect(await r.json()).toEqual({ ok: true, id: "e9", rev: 0 });
    expect(m.s.criarEstudo.mock.calls[0][1]).toEqual({ ownerId: "u1", titulo: "Java", arvore: [] });
  });
  it("POST com árvore inválida: 400", async () => {
    const { ErroArvore } = await import("@/lib/estudo/arvore");
    m.s.criarEstudo = vi.fn(async () => { throw new ErroArvore("invalida"); });
    expect((await POST(req("POST", { titulo: "x", arvore: "?" }))).status).toBe(400);
  });
});
