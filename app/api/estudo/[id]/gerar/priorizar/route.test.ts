import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, papel: null as any, priorizar: vi.fn() }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({}), papelNoEstudo: async () => m.papel }));
vi.mock("@/lib/queue/estudoGerar", () => ({ priorizarNaFila: (...a: any[]) => m.priorizar(...a) }));

import { POST } from "./route";

const req = (body: unknown) => new Request("http://x/api/estudo/e1/gerar/priorizar", { method: "POST", body: JSON.stringify(body) });
const ctx = { params: { id: "e1" } };

beforeEach(() => {
  m.userId = "u1"; m.priorizar = vi.fn(async () => true);
  m.papel = { papel: "membro", estudo: { id: "e1", geracao: { ordem: ["l1", "l2"] } } };
  process.env.ESTUDO_ARTEFATO = "1"; process.env.ESTUDO_GERADOR = "1";
});
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; delete process.env.ESTUDO_GERADOR; });

describe("POST /api/estudo/[id]/gerar/priorizar", () => {
  it("flag desligada: 404", async () => {
    delete process.env.ESTUDO_GERADOR;
    expect((await POST(req({ noId: "l1" }), ctx)).status).toBe(404);
  });
  it("sem papel: 404", async () => {
    m.papel = null;
    expect((await POST(req({ noId: "l1" }), ctx)).status).toBe(404);
    expect(m.priorizar).not.toHaveBeenCalled();
  });
  it("noId fora da ordem: 400", async () => {
    expect((await POST(req({ noId: "zz" }), ctx)).status).toBe(400);
  });
  it("ok: 204 e prioriza", async () => {
    expect((await POST(req({ noId: "l2" }), ctx)).status).toBe(204);
    expect(m.priorizar).toHaveBeenCalledWith("e1", "l2");
  });
});
