import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ chamadas: [] as any[] }));
vi.mock("@/lib/conselho/deps.server", () => ({ depsCicloReais: async () => ({ fake: true }) }));
vi.mock("@/lib/conselho/acompanhar/ciclo", () => ({ rodarCiclo: async (_d: unknown, o: unknown) => { m.chamadas.push(o); return { ligado: true, estudos: 1, pessoas: 2, degraus: { 1: 1, 2: 0, 3: 0, 4: 0 }, pulados: { orcamento: 0, quiet: 0, silenciado: 0, online: 0 } }; } }));
import { POST } from "./route";

const U = "a".repeat(24);
const req = (q = "", token?: string) => new Request(`http://x/api/estudo/acompanhar${q}`, { method: "POST", headers: token ? { "x-internal-token": token } : {} });
beforeEach(() => { m.chamadas = []; Object.assign(process.env, { ESTUDO_ARTEFATO: "1", ESTUDO_CONSELHO: "1", ESTUDO_ACOMPANHAR: "1", WHATSAPP_INTERNAL_TOKEN: "segredo" }); });
afterEach(() => { for (const k of ["ESTUDO_ARTEFATO", "ESTUDO_CONSELHO", "ESTUDO_ACOMPANHAR", "WHATSAPP_INTERNAL_TOKEN"]) delete process.env[k]; });

describe("POST /api/estudo/acompanhar (interno)", () => {
  it("flag desligada → 404, mesmo com o token", async () => {
    delete process.env.ESTUDO_ACOMPANHAR;
    expect((await POST(req("", "segredo"))).status).toBe(404);
    process.env.ESTUDO_ACOMPANHAR = "1"; delete process.env.ESTUDO_CONSELHO;
    expect((await POST(req("", "segredo"))).status).toBe(404);
    expect(m.chamadas).toEqual([]);
  });
  it("sem x-internal-token (ou errado, ou sem token configurado) → 401", async () => {
    expect((await POST(req())).status).toBe(401);
    expect((await POST(req("", "errado"))).status).toBe(401);
    delete process.env.WHATSAPP_INTERNAL_TOKEN;
    expect((await POST(req("", "segredo"))).status).toBe(401);
    expect(m.chamadas).toEqual([]);
  });
  it("com o token: roda o ciclo e devolve a contagem; ?seco=1&userId passa adiante; userId torto = 400", async () => {
    const r = await POST(req("", "segredo"));
    expect(r.status).toBe(200); expect(await r.json()).toMatchObject({ estudos: 1, pessoas: 2, degraus: { 1: 1 } });
    await POST(req(`?seco=1&userId=${U}`, "segredo"));
    expect(m.chamadas).toEqual([{ seco: false, userId: undefined }, { seco: true, userId: U }]);
    expect((await POST(req("?userId=../x", "segredo"))).status).toBe(400);
  });
});
