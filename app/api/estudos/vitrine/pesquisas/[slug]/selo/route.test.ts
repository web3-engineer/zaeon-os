/** P4 · GET /api/estudos/vitrine/pesquisas/[slug]/selo: público, só de pesquisa publicada COM selo. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ pesquisa: null as any }));
vi.mock("@/src/lib/prisma", () => ({
  prisma: {
    pesquisaVitrine: { findUnique: async () => m.pesquisa },
    exameAutor: { findUnique: async () => ({ notas: [2, 2, 1, 1], updatedAt: new Date("2026-11-28T15:00:00Z") }) },
    questProva: { findMany: async () => [] },
    credential: { findFirst: async () => null },
  },
}));

import { GET } from "./route";
const get = (slug: string) => GET(new Request("http://x"), { params: { slug } });
beforeEach(() => { m.pesquisa = null; });

describe("selo público", () => {
  it("pesquisa publicada com selo → a prova pública", async () => {
    m.pesquisa = { id: "p", slug: "contas", titulo: "T", autor: "Ana", status: "publicada", seloVerificado: true, cursoId: "solana-basico", exameId: "e".repeat(24), contaId: "a".repeat(24) };
    const j = await (await get("contas")).json();
    expect(j).toMatchObject({ titulo: "T", autor: "Ana", trilha: "Solana Blockchain Basics", nota: "6/8" });
  });
  it("sem selo, não publicada, inexistente ou slug inválido → 404", async () => {
    m.pesquisa = { id: "p", slug: "x", status: "publicada", seloVerificado: false };
    expect((await get("x")).status).toBe(404);
    m.pesquisa = { id: "p", slug: "x", status: "recusada", seloVerificado: true };
    expect((await get("x")).status).toBe(404);
    m.pesquisa = null;
    expect((await get("x")).status).toBe(404);
    expect((await get("../x")).status).toBe(404);
  });
});
