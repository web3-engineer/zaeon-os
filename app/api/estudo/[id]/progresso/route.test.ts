import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, marcar: vi.fn(), anotar: vi.fn() }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({}) }));
vi.mock("@/lib/estudo/progressoAlunoServer", () => ({ marcarLicao: (...a: any[]) => m.marcar(...a), anotarResultado: (...a: any[]) => m.anotar(...a) }));
beforeEach(() => { m.userId = "u1"; m.marcar = vi.fn(async () => ({ ok: true, feitas: ["l1"] })); process.env.ESTUDO_ARTEFATO = "1"; });
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; });
const req = (body?: unknown, headers?: Record<string, string>) => new Request("http://x/api/estudo/e1/progresso", { method: "POST", headers, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = { params: { id: "e1" } };

import { POST } from "./route";

describe("POST /api/estudo/[id]/progresso (#926)", () => {
  it("flag off = 404; sem sessão = 401", async () => {
    delete process.env.ESTUDO_ARTEFATO;
    expect((await POST(req({ licaoId: "l1", feito: true }), ctx)).status).toBe(404);
    process.env.ESTUDO_ARTEFATO = "1";
    m.userId = null;
    expect((await POST(req({ licaoId: "l1", feito: true }), ctx)).status).toBe(401);
  });
  it("marca com o usuário da SESSÃO e devolve as feitas", async () => {
    const r = await POST(req({ licaoId: "l1", feito: true, userId: "hacker" }), ctx);
    expect(await r.json()).toEqual({ ok: true, feitas: ["l1"] });
    expect(m.marcar.mock.calls[0].slice(1)).toEqual(["e1", "u1", "l1", true]);
  });
  it("o resultado vai limpo, com o usuário da SESSÃO; estranho = 400", async () => {
    m.anotar = vi.fn(async () => ({ ok: true, feitas: [] }));
    const r = await POST(req({ licaoId: "l1", resultado: { vistos: 3, total: 8, seg: 61.4, resp: { ab: -1 }, lixo: "x" } }), ctx);
    expect([r.status, await r.json()]).toEqual([200, { ok: true }]);
    expect(m.anotar.mock.calls[0].slice(1)).toEqual(["e1", "u1", "l1", { vistos: 3, total: 8, seg: 61, resp: { ab: -1 } }]);
    for (const b of [{ licaoId: "l1", resultado: "x" }, { licaoId: "", resultado: {} }]) expect((await POST(req(b), ctx)).status).toBe(400);
    expect(m.marcar).not.toHaveBeenCalled();
  });
  it("corpo estranho = 400, sem chamar o banco", async () => {
    for (const b of [undefined, {}, { licaoId: "l1" }, { licaoId: "l1", feito: "sim" }, { licaoId: "", feito: true }, { licaoId: "x".repeat(201), feito: true }, { licaoId: 3, feito: true }]) {
      expect((await POST(req(b), ctx)).status).toBe(400);
    }
    expect(m.marcar).not.toHaveBeenCalled();
  });
  it("CSRF: POST vindo de outra origem = 403, sem chamar o banco; a nossa origem passa", async () => {
    expect((await POST(req({ licaoId: "l1", feito: true }, { origin: "https://outro.zaeon.io" }), ctx)).status).toBe(403);
    expect(m.marcar).not.toHaveBeenCalled();
    expect((await POST(req({ licaoId: "l1", feito: true }, { origin: "http://x" }), ctx)).status).toBe(200);
  });
  it("a leitura do progresso falhou = 503 (nada gravado)", async () => {
    m.marcar = vi.fn(async () => ({ ok: false, motivo: "falha" }));
    expect((await POST(req({ licaoId: "l1", feito: true }), ctx)).status).toBe(503);
  });
  it("sem papel = 404; lição que não existe = 400", async () => {
    m.marcar = vi.fn(async () => ({ ok: false, motivo: "nao_existe" }));
    expect((await POST(req({ licaoId: "l1", feito: true }), ctx)).status).toBe(404);
    m.marcar = vi.fn(async () => ({ ok: false, motivo: "invalida" }));
    expect((await POST(req({ licaoId: "l1", feito: false }), ctx)).status).toBe(400);
  });
});
