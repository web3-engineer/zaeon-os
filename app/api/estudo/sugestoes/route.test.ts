import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ userId: "u1" as string | null, listar: vi.fn(), sugerir: vi.fn() }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/agent/transcript", () => ({ resolveUserId: async () => m.userId }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({}), listarEstudos: (...a: any[]) => m.listar(...a) }));
vi.mock("@/lib/estudo/gerador/sugestoes", async (orig) => ({ ...(await orig<object>()), sugerir: (...a: any[]) => m.sugerir(...a) }));

import { GET } from "./route";
import { limparCacheSugestoes } from "@/lib/estudo/gerador/cacheSugestoes";

const req = () => new Request("http://x/api/estudo/sugestoes");
beforeEach(() => {
  m.userId = "u1"; limparCacheSugestoes();
  m.listar = vi.fn(async () => Array.from({ length: 12 }, (_, i) => ({ titulo: `Estudo ${i}` })));
  m.sugerir = vi.fn(async () => [{ tema: "Anchor", porque: "você estudou Solana" }]);
  process.env.ESTUDO_ARTEFATO = "1"; process.env.ESTUDO_GERADOR = "1";
});
afterEach(() => { delete process.env.ESTUDO_ARTEFATO; delete process.env.ESTUDO_GERADOR; });

describe("GET /api/estudo/sugestoes", () => {
  it("flag desligada: 404", async () => {
    delete process.env.ESTUDO_GERADOR;
    expect((await GET(req())).status).toBe(404);
  });
  it("sinais = os títulos dos 10 últimos estudos; devolve { sugestoes }", async () => {
    const d = await (await GET(req())).json();
    expect(d).toEqual({ sugestoes: [{ tema: "Anchor", porque: "você estudou Solana" }] });
    expect(m.sugerir.mock.calls[0][0]).toEqual({ estudos: Array.from({ length: 10 }, (_, i) => `Estudo ${i}`) });
  });
  it("2ª chamada da mesma pessoa no mesmo dia não chama o modelo de novo; outra pessoa chama", async () => {
    await GET(req()); await GET(req());
    expect(m.sugerir).toHaveBeenCalledTimes(1);
    m.userId = "u2"; await GET(req());
    expect(m.sugerir).toHaveBeenCalledTimes(2);
  });
});
