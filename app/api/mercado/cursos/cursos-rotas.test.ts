/** Marketplace · as rotas do curso de autor: banco fora do ar → 503 (tente de novo), nunca 500. */
import { describe, it, expect, vi, beforeAll } from "vitest";

vi.mock("@/lib/mercado/flags", () => ({ exigirMercado: () => null }));
vi.mock("@/lib/studio/auth", () => ({ studioUid: async () => "a".repeat(24) }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/publicacao/exame", () => ({ genReal: async () => ({}) }));
const fora = async () => { throw new Error("banco fora do ar"); };
vi.mock("@/src/lib/prisma", () => ({
  prisma: { pesquisaVitrine: { findUnique: fora }, cursoAutor: { findUnique: fora, create: fora, update: fora }, compra: { count: fora }, questProva: { findMany: fora } },
}));

let cursos: typeof import("./route"), curso: typeof import("./[slug]/route");
beforeAll(async () => { cursos = await import("./route"); curso = await import("./[slug]/route"); });
const req = (body?: unknown) => new Request("http://x/api/mercado/cursos?pesquisa=contas", body ? { method: "POST", body: JSON.stringify(body) } : undefined);

describe("banco fora do ar", () => {
  it("GET e POST /cursos → 503", async () => {
    expect((await cursos.GET(req())).status).toBe(503);
    const r = await cursos.POST(req({ pesquisa: "contas" }));
    expect(r.status).toBe(503);
    expect((await r.json()).code).toBe("rede");
  });
  it("GET e PATCH /cursos/[slug] → 503", async () => {
    expect((await curso.GET(req(), { params: { slug: "contas" } })).status).toBe(503);
    expect((await curso.PATCH(new Request("http://x", { method: "PATCH", body: "{}" }), { params: { slug: "contas" } })).status).toBe(503);
  });
});
