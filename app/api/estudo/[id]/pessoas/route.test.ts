import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ membrosWhere: null as any, userId: "u1" as string | null, s: {} as Record<string, any>, c: {} as Record<string, any> }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/src/lib/prisma", () => ({ prisma: { user: { findMany: async () => [{ id: "p1", name: "Ana" }] }, estudoMembro: { findMany: async (a: any) => (m.membrosWhere = a.where, [{ userId: "p1", papel: "editor" }, { userId: "p2", papel: "leitor" }]) } } }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({}), ...Object.fromEntries(["papelNoEstudo","criarEstudo","listarEstudos","lerEstudo","salvarArvore","criarArquivo","moverArquivo","renomearArquivo","apagarArquivo","apagarEstudo"].map((k) => [k, (...a: any[]) => m.s[k](...a)])) }));
vi.mock("@/lib/estudo/convites", () => Object.fromEntries(["criarConviteEstudo","responderConviteEstudo","removerMembro","conviteDoUsuario"].map((k) => [k, (...a: any[]) => m.c[k](...a)])));
beforeEach(() => { m.userId = "u1"; m.s = {}; m.c = {}; process.env.ESTUDO_ARTEFATO = "1"; });
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; });
const req = (method: string, body?: unknown, qs = "") => new Request("http://x/api/estudo" + qs, { method, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = { params: { id: "e1" } };

import { DELETE, GET, POST } from "./route";

describe("/api/estudo/[id]/pessoas", () => {
  it("flag off 404; sem sessão 401", async () => {
    delete process.env.ESTUDO_ARTEFATO;
    expect((await GET(req("GET", undefined, "?q=an"), ctx)).status).toBe(404);
    process.env.ESTUDO_ARTEFATO = "1"; m.userId = null;
    expect((await POST(req("POST", {}), ctx)).status).toBe(401);
  });
  it("só o dono: editor 403, estranho 404, convite não é criado", async () => {
    m.c.criarConviteEstudo = vi.fn(); m.c.removerMembro = vi.fn();
    m.s.papelNoEstudo = vi.fn(async () => ({ papel: "editor" }));
    expect((await GET(req("GET", undefined, "?q=an"), ctx)).status).toBe(403);
    expect((await POST(req("POST", { userId: "p1", papel: "leitor" }), ctx)).status).toBe(403);
    expect((await DELETE(req("DELETE", undefined, "?userId=p1"), ctx)).status).toBe(403);
    m.s.papelNoEstudo = vi.fn(async () => null);
    expect((await GET(req("GET", undefined, "?q=an"), ctx)).status).toBe(404);
    expect(m.c.criarConviteEstudo).not.toHaveBeenCalled();
    expect(m.c.removerMembro).not.toHaveBeenCalled();
  });
  it("dono busca (q<2 vazio), convida e remove", async () => {
    m.s.papelNoEstudo = vi.fn(async () => ({ papel: "dono" }));
    expect(await (await GET(req("GET", undefined, "?q=a"), ctx)).json()).toEqual({ pessoas: [] });
    expect(await (await GET(req("GET", undefined, "?q=ana"), ctx)).json()).toEqual({ pessoas: [{ id: "p1", name: "Ana" }] });
    m.c.criarConviteEstudo = vi.fn(async () => ({ ok: true }));
    expect((await POST(req("POST", { userId: "p1", papel: "editor" }), ctx)).status).toBe(200);
    expect(m.c.criarConviteEstudo).toHaveBeenCalledWith("e1", "u1", "p1", "editor");
    m.c.criarConviteEstudo = vi.fn(async () => ({ ok: false, reason: "conflict" }));
    expect((await POST(req("POST", { userId: "p1", papel: "editor" }), ctx)).status).toBe(409);
    expect((await POST(req("POST", { papel: "editor" }), ctx)).status).toBe(400);
    m.c.removerMembro = vi.fn(async () => ({ ok: true }));
    expect((await DELETE(req("DELETE", undefined, "?userId=p1"), ctx)).status).toBe(200);
    expect(m.c.removerMembro).toHaveBeenCalledWith("e1", "u1", "p1");
  });
  it("?membros=1 (só o dono): os membros com nome e papel, do estudo pedido", async () => {
    m.s.papelNoEstudo = vi.fn(async () => ({ papel: "editor" }));
    expect((await GET(req("GET", undefined, "?membros=1"), ctx)).status).toBe(403);
    m.s.papelNoEstudo = vi.fn(async () => ({ papel: "dono" }));
    expect(await (await GET(req("GET", undefined, "?membros=1"), ctx)).json()).toEqual({ membros: [{ userId: "p1", nome: "Ana", papel: "editor" }, { userId: "p2", nome: "", papel: "leitor" }] });
    expect(m.membrosWhere).toEqual({ estudoId: "e1" });
  });
});
