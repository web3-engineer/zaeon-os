/** P4 · o admin tira do ar uma pesquisa COM selo → o selo sai e a AURA do estudo publicado é revertida. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ linha: null as any, atualizado: null as any, reversoes: [] as any[], pedidos: [] as any[] }));
vi.mock("@/lib/orquestra/console", () => ({ autorizar: async () => true }));
vi.mock("@/lib/aura/ledger", () => ({ reverseAura: async (_db: any, i: any) => { m.reversoes.push(i); return { ok: true }; } }));
vi.mock("@/src/lib/prisma", () => ({
  prisma: {
    pesquisaVitrine: {
      findUnique: async () => m.linha,
      update: async ({ data }: any) => { m.atualizado = data; return { ...m.linha, ...data }; },
      delete: async () => m.linha,
    },
    pedidoEstudo: { updateMany: async ({ where, data }: any) => { m.pedidos.push({ id: where.id, data }); return { count: 1 }; } },
  },
}));

import { PATCH, DELETE } from "./route";

const ID = "f".repeat(24);
const patch = (b: unknown) => PATCH(new Request("http://x", { method: "PATCH", body: JSON.stringify(b) }), { params: { id: ID } });
beforeEach(() => { m.atualizado = null; m.reversoes = []; m.pedidos = []; });

describe("PATCH admin · pesquisa com selo", () => {
  it("recusar uma pesquisa com selo → selo sai e a AURA study_published é revertida", async () => {
    m.linha = { id: ID, contaId: "a".repeat(24), seloVerificado: true, status: "publicada" };
    expect((await patch({ status: "recusada", motivo: "plágio" })).status).toBe(200);
    expect(m.atualizado).toMatchObject({ status: "recusada", seloVerificado: false });
    expect(m.reversoes).toEqual([expect.objectContaining({ userId: "a".repeat(24), source: "study_published", refId: ID })]);
  });
  it("recusar uma pesquisa comum → nada de AURA", async () => {
    m.linha = { id: ID, contaId: "a".repeat(24), seloVerificado: false, status: "pendente" };
    await patch({ status: "recusada" });
    expect(m.reversoes).toHaveLength(0);
  });
});

describe("revisão P4 · reverter o selo", () => {
  it("recusar a pesquisa com selo reabre o pedido que ela fechou", async () => {
    m.linha = { id: ID, contaId: "a".repeat(24), seloVerificado: true, status: "publicada", pedidoId: "p".repeat(24) };
    await patch({ status: "recusada" });
    expect(m.pedidos).toEqual([{ id: "p".repeat(24), data: { status: "aberto", pesquisaId: null, responsavelId: null, assumidoAte: null } }]);
  });
  it("APAGAR uma pesquisa com selo também reverte a AURA", async () => {
    m.linha = { id: ID, contaId: "a".repeat(24), seloVerificado: true, status: "publicada", pedidoId: null };
    expect((await DELETE(new Request("http://x", { method: "DELETE" }), { params: { id: ID } })).status).toBe(200);
    expect(m.reversoes).toEqual([expect.objectContaining({ source: "study_published", refId: ID })]);
  });
});
