import { beforeEach, describe, expect, it, vi } from "vitest";
const EU = "a".repeat(24), ELA = "b".repeat(24), EST = "c".repeat(24);
const m = vi.hoisted(() => ({ u: null as null | { id: string; name: string }, papeis: {} as Record<string, string>, abrir: null as any }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => null }));
vi.mock("@/lib/canal/server", () => ({
  prisma: {},
  sessaoUsuario: async () => m.u,
  pessoas: async (ids: string[]) => new Map(ids.map((id) => [id, { id, nome: "Giulia", avatar: "g.png" }])),
  isObjectId: (s: string) => /^[a-f0-9]{24}$/i.test(s),
}));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({}), papelNoEstudo: async (_db: unknown, _e: string, userId: string) => (m.papeis[userId] ? { papel: m.papeis[userId] } : null) }));
vi.mock("@/lib/mensagens/dmPessoa", () => ({ abrirDmComPessoa: (...a: unknown[]) => m.abrir(...a) }));

import { POST } from "./route";

const req = (body: unknown, origin?: string) => new Request("http://x/api/mensagens/pessoa", {
  method: "POST", headers: { "content-type": "application/json", ...(origin ? { origin } : {}) }, body: JSON.stringify(body),
});
beforeEach(() => {
  process.env.MENSAGENS = "1";
  m.u = { id: EU, name: "Don" };
  m.papeis = { [EU]: "dono", [ELA]: "leitor" };
  m.abrir = vi.fn(async () => "d".repeat(24));
});

describe("POST /api/mensagens/pessoa", () => {
  it("Mensagens desligadas: 404", async () => {
    delete process.env.MENSAGENS;
    expect((await POST(req({ userId: ELA, estudoId: EST }))).status).toBe(404);
  });
  it("sem sessão: 401; de outro site: 403", async () => {
    expect((await POST(req({ userId: ELA, estudoId: EST }, "https://malvado.com"))).status).toBe(403);
    m.u = null;
    expect((await POST(req({ userId: ELA, estudoId: EST }))).status).toBe(401);
  });
  it("corpo inválido ou eu mesmo: 400", async () => {
    expect((await POST(req({ userId: "x", estudoId: EST }))).status).toBe(400);
    expect((await POST(req({ userId: ELA }))).status).toBe(400);
    expect((await POST(req({ userId: EU, estudoId: EST }))).status).toBe(400);
  });
  it("sem estudo em comum: 404 e nada é criado", async () => {
    m.papeis = { [EU]: "dono" };
    expect((await POST(req({ userId: ELA, estudoId: EST }))).status).toBe(404);
    m.papeis = { [ELA]: "editor" };
    expect((await POST(req({ userId: ELA, estudoId: EST }))).status).toBe(404);
    expect(m.abrir).not.toHaveBeenCalled();
  });
  it("dividem o estudo (até leitor): abre e devolve o item da conversa", async () => {
    const r = await POST(req({ userId: ELA, estudoId: EST }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ item: { id: "d".repeat(24), tipo: "pessoa", chave: ELA, titulo: "Giulia", avatar: "g.png", ultima: null, naoLidas: 0 } });
    expect(m.abrir).toHaveBeenCalledWith(expect.anything(), EU, ELA, expect.stringContaining("Giulia"));
  });
});
