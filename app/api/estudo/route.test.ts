import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, s: {} as Record<string, any>, c: {} as Record<string, any> }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/src/lib/prisma", () => ({ prisma: { user: { findMany: async () => [{ id: "p1", name: "Ana" }] } } }));
// #926: o GET da lista lê o progresso da pessoa (User.progressoEstudos)
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({ user: { findUnique: async (a: any) => (a?.where?.id === m.userId ? (m as any).usuario ?? null : null) } }), ...Object.fromEntries(["papelNoEstudo","criarEstudo","listarEstudos","lerEstudo","salvarArvore","criarArquivo","moverArquivo","renomearArquivo","apagarArquivo","apagarEstudo"].map((k) => [k, (...a: any[]) => m.s[k](...a)])) }));
vi.mock("@/lib/estudo/virar", () => ({ virarEstudo: (...a: any[]) => m.s.virarEstudo(...a) }));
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
    m.s.listarEstudos = vi.fn(async () => [{ id: "e1", licaoIds: [] }]);
    expect(await (await GET(req("GET"))).json()).toEqual({ estudos: [{ id: "e1", progresso: { licoes: 0, feitas: 0 } }] });
    expect(m.s.listarEstudos.mock.calls[0][1]).toBe("u1");
  });
  it("GET: cada estudo vem com o MEU progresso, e os ids das lições não saem (#926)", async () => {
    m.s.listarEstudos = vi.fn(async () => [{ id: "e1", licaoIds: ["l1", "l2"] }, { id: "e2", licaoIds: ["x"] }]);
    (m as any).usuario = { progressoEstudos: { e1: { feitas: ["l1", "apagada"], em: 50 } } };
    const d = await (await GET(req("GET"))).json();
    (m as any).usuario = null;
    expect(d.estudos).toEqual([{ id: "e1", progresso: { licoes: 2, feitas: 1, em: 50, passo: 2 } }, { id: "e2", progresso: { licoes: 1, feitas: 0, passo: 1 } }]);
  });
  it("GET #930: sai só o nome da lição de agora (passoNome); os nomes das outras não saem", async () => {
    m.s.listarEstudos = vi.fn(async () => [{ id: "e1", licaoIds: ["l1", "l2"], licaoTitulos: ["Fase clara", "Fase escura"] }]);
    (m as any).usuario = { progressoEstudos: { e1: { feitas: ["l1"], em: 50 } } };
    const d = await (await GET(req("GET"))).json();
    (m as any).usuario = null;
    expect(d.estudos).toEqual([{ id: "e1", progresso: { licoes: 2, feitas: 1, em: 50, passo: 2, passoNome: "Fase escura" } }]);
    expect(JSON.stringify(d)).not.toContain("Fase clara");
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
  it("POST { deConversa }: vira estudo com o userId da sessão; 404/409/400", async () => {
    m.s.virarEstudo = vi.fn(async () => ({ ok: true, id: "e5", rev: 0 }));
    expect(await (await POST(req("POST", { deConversa: "s1", userId: "hacker" }))).json()).toEqual({ ok: true, id: "e5", rev: 0 });
    expect(m.s.virarEstudo.mock.calls[0][1]).toEqual({ userId: "u1", scopeId: "s1" });
    m.s.virarEstudo = vi.fn(async () => ({ ok: false, motivo: "nao_existe" }));
    expect((await POST(req("POST", { deConversa: "s1" }))).status).toBe(404);
    m.s.virarEstudo = vi.fn(async () => ({ ok: false, motivo: "conflito", estudoId: "e7" }));
    const r = await POST(req("POST", { deConversa: "s1" }));
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ estudoId: "e7" });
    expect((await POST(req("POST", { deConversa: "x".repeat(201) }))).status).toBe(400);
    expect((await POST(req("POST", { deConversa: 5 }))).status).toBe(400);
  });
});
