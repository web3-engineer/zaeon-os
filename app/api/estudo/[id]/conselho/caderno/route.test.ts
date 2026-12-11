import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ papel: null as any, apagar: [] as any[] }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => "u".repeat(24) }));
vi.mock("@/lib/estudo/server", () => ({ papelNoEstudo: async () => m.papel }));
vi.mock("@/lib/conselho/server", () => ({ prismaConselho: async () => ({}), apagarMeuCaderno: async (_db: unknown, e: string, u: string) => { m.apagar.push([e, u]); return 2; } }));
import { DELETE } from "./route";

const E = "e".repeat(24);
const req = (origin?: string) => new Request(`http://x/api/estudo/${E}/conselho/caderno`, { method: "DELETE", headers: origin ? { origin } : {} });
const p = { params: { id: E } };
beforeEach(() => { m.papel = { papel: "leitor" }; m.apagar = []; Object.assign(process.env, { ESTUDO_ARTEFATO: "1", ESTUDO_CONSELHO: "1" }); });
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; delete process.env.ESTUDO_CONSELHO; });

describe("DELETE /api/estudo/[id]/conselho/caderno", () => {
  it("flag desligada → 404 e nada é apagado", async () => {
    delete process.env.ESTUDO_CONSELHO;
    expect((await DELETE(req(), p)).status).toBe(404); expect(m.apagar).toEqual([]);
  });
  it("quem não é do estudo → 404; outra origem → 403", async () => {
    m.papel = null;
    expect((await DELETE(req(), p)).status).toBe(404);
    m.papel = { papel: "leitor" };
    expect((await DELETE(req("https://mal.com"), p)).status).toBe(403);
    expect(m.apagar).toEqual([]);
  });
  it("apaga só o Caderno de QUEM PEDE (o userId vem da sessão, nunca do corpo)", async () => {
    const r = await DELETE(req(), p);
    expect(r.status).toBe(200); expect(await r.json()).toEqual({ ok: true, apagadas: 2 });
    expect(m.apagar).toEqual([[E, "u".repeat(24)]]);
  });
});
