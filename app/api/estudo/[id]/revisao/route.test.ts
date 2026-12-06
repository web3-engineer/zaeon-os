import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, r: {} as Record<string, any> }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/lib/mercado/flags", () => ({ mercadoCompleto: () => true }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({}) }));
vi.mock("@/lib/estudo/revisaoServer", () => ({
  genRevisor: "gen",
  revisarEstudo: (...a: any[]) => m.r.revisarEstudo(...a),
  estadoDoEstudo: (...a: any[]) => m.r.estadoDoEstudo(...a),
}));
beforeEach(() => { m.userId = "u1"; m.r = {}; process.env.ESTUDO_ARTEFATO = "1"; process.env.ESTUDO_CURSO = "1"; });
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; delete process.env.ESTUDO_CURSO; });
const req = (method: string, body?: unknown) => new Request("http://x/api/estudo/e1/revisao", { method, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = { params: { id: "e1" } };
import { GET, POST } from "./route";

describe("/api/estudo/[id]/revisao", () => {
  it("flag desligada = 404 antes de tudo", async () => {
    delete process.env.ESTUDO_CURSO;
    m.r.revisarEstudo = vi.fn();
    expect((await POST(req("POST", { academico: false }), ctx)).status).toBe(404);
    expect((await GET(req("GET"), ctx)).status).toBe(404);
    expect(m.r.revisarEstudo).not.toHaveBeenCalled();
  });
  it("sem sessão = 401", async () => {
    m.userId = null;
    expect((await POST(req("POST", { academico: false }), ctx)).status).toBe(401);
  });
  it("POST sem corpo válido = 400", async () => {
    m.r.revisarEstudo = vi.fn();
    for (const b of [undefined, {}, { academico: "sim" }, { academico: false, noId: 5 }, { academico: false, noId: "a b!" }]) {
      expect((await POST(req("POST", b), ctx)).status).toBe(400);
    }
    expect(m.r.revisarEstudo).not.toHaveBeenCalled();
  });
  it("POST ok devolve licoes e limite; userId da sessão", async () => {
    m.r.revisarEstudo = vi.fn(async () => ({ ok: true, licoes: [{ noId: "l1", revisao: "agentes" }], limite: true }));
    const r = await POST(req("POST", { academico: true, noId: "l1", userId: "outro" }), ctx);
    expect(await r.json()).toEqual({ licoes: [{ noId: "l1", revisao: "agentes" }], limite: true });
    expect(m.r.revisarEstudo.mock.calls[0].slice(1, 4)).toEqual(["e1", "u1", { academico: true, noId: "l1" }]);
  });
  it("POST: não-dono 403, estranho 404", async () => {
    for (const [motivo, st] of [["sem_permissao", 403], ["nao_existe", 404]] as const) {
      m.r.revisarEstudo = vi.fn(async () => ({ ok: false, motivo }));
      expect((await POST(req("POST", { academico: false }), ctx)).status).toBe(st);
    }
  });
  it("GET devolve estados como objeto, academico, pronto, curso; estranho 404", async () => {
    m.r.estadoDoEstudo = vi.fn(async () => ({ estados: new Map([["l1", { revisao: "agentes" }]]), academico: false, pronto: { ok: false, motivo: "sem_licoes" }, curso: null }));
    expect(await (await GET(req("GET"), ctx)).json()).toEqual({ estados: { l1: { revisao: "agentes" } }, academico: false, pronto: { ok: false, motivo: "sem_licoes" }, curso: null });
    m.r.estadoDoEstudo = vi.fn(async () => null);
    expect((await GET(req("GET"), ctx)).status).toBe(404);
  });
});
