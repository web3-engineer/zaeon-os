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

import { POST } from "./route";

describe("POST /api/estudo/convites/[id]", () => {
  it("flag off 404; sem sessão 401; aceitar tem que ser boolean", async () => {
    delete process.env.ESTUDO_ARTEFATO;
    expect((await POST(req("POST", { aceitar: true }), ctx)).status).toBe(404);
    process.env.ESTUDO_ARTEFATO = "1"; m.userId = null;
    expect((await POST(req("POST", { aceitar: true }), ctx)).status).toBe(401);
    m.userId = "u1"; m.c.responderConviteEstudo = vi.fn();
    expect((await POST(req("POST", { aceitar: "sim" }), ctx)).status).toBe(400);
    expect(m.c.responderConviteEstudo).not.toHaveBeenCalled();
  });
  it("responde com o userId da sessão e mapeia os motivos", async () => {
    m.c.responderConviteEstudo = vi.fn(async () => ({ ok: true }));
    expect((await POST(req("POST", { aceitar: true }), ctx)).status).toBe(200);
    expect(m.c.responderConviteEstudo).toHaveBeenCalledWith("e1", "u1", true);
    for (const [reason, st] of [["not_found", 404], ["conflict", 409], ["invalid", 400]] as const) {
      m.c.responderConviteEstudo = vi.fn(async () => ({ ok: false, reason }));
      expect((await POST(req("POST", { aceitar: false }), ctx)).status).toBe(st);
    }
  });
  it("transação que lança (Estudo indisponível) = 404", async () => {
    m.c.responderConviteEstudo = vi.fn(async () => { throw new Error("Estudo indisponível"); });
    expect((await POST(req("POST", { aceitar: true }), ctx)).status).toBe(404);
  });
});
