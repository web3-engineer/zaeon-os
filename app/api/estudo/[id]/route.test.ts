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

import { DELETE, GET, PUT } from "./route";

describe("/api/estudo/[id]", () => {
  it("flag off: 404 em tudo", async () => {
    delete process.env.ESTUDO_ARTEFATO;
    for (const r of [await GET(req("GET"), ctx), await PUT(req("PUT", { arvore: [], rev: 0 }), ctx), await DELETE(req("DELETE"), ctx)]) expect(r.status).toBe(404);
  });
  it("sem sessão: 401", async () => {
    m.userId = null;
    expect((await GET(req("GET"), ctx)).status).toBe(401);
    expect((await PUT(req("PUT", { arvore: [], rev: 0 }), ctx)).status).toBe(401);
    expect((await DELETE(req("DELETE"), ctx)).status).toBe(401);
  });
  it("GET: estranho = 404; membro recebe { estudo, arquivos, papel }", async () => {
    m.s.lerEstudo = vi.fn(async () => null);
    expect((await GET(req("GET"), ctx)).status).toBe(404);
    m.s.lerEstudo = vi.fn(async () => ({ estudo: { id: "e1" }, arquivos: [], papel: "leitor" }));
    expect(await (await GET(req("GET"), ctx)).json()).toEqual({ estudo: { id: "e1" }, arquivos: [], papel: "leitor" });
  });
  it("PUT: ok devolve rev; conflito = 409 com atual; leitor = 403; estranho = 404; invalida = 400", async () => {
    m.s.salvarArvore = vi.fn(async () => ({ ok: true, rev: 3 }));
    expect(await (await PUT(req("PUT", { arvore: [], rev: 2 }), ctx)).json()).toEqual({ ok: true, rev: 3 });
    expect(m.s.salvarArvore.mock.calls[0].slice(2)).toEqual(["u1", { arvore: [], rev: 2 }]);
    m.s.salvarArvore = vi.fn(async () => ({ ok: false, motivo: "conflito", atual: { arvore: [1], rev: 5 } }));
    const c = await PUT(req("PUT", { arvore: [], rev: 2 }), ctx);
    expect(c.status).toBe(409);
    expect(await c.json()).toMatchObject({ atual: { arvore: [1], rev: 5 } });
    for (const [motivo, st] of [["sem_permissao", 403], ["nao_existe", 404], ["invalida", 400]] as const) {
      m.s.salvarArvore = vi.fn(async () => ({ ok: false, motivo }));
      expect((await PUT(req("PUT", { arvore: [], rev: 2 }), ctx)).status).toBe(st);
    }
  });
  it("PUT: rev não inteiro = 400 e o repositório não é chamado", async () => {
    m.s.salvarArvore = vi.fn();
    for (const rev of ["1", 1.5, null, undefined]) expect((await PUT(req("PUT", { arvore: [], rev }), ctx)).status).toBe(400);
    expect(m.s.salvarArvore).not.toHaveBeenCalled();
  });
  it("DELETE: dono ok; editor 403; estranho 404", async () => {
    m.s.apagarEstudo = vi.fn(async () => ({ ok: true }));
    expect((await DELETE(req("DELETE"), ctx)).status).toBe(200);
    m.s.apagarEstudo = vi.fn(async () => ({ ok: false, motivo: "sem_permissao" }));
    expect((await DELETE(req("DELETE"), ctx)).status).toBe(403);
    m.s.apagarEstudo = vi.fn(async () => ({ ok: false, motivo: "nao_existe" }));
    expect((await DELETE(req("DELETE"), ctx)).status).toBe(404);
  });
});
