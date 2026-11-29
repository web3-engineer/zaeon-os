/** P4 · o admin tira do ar uma pesquisa COM selo → o selo sai e a AURA do estudo publicado é revertida. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ linha: null as any, atualizado: null as any, reversoes: [] as any[] }));
vi.mock("@/lib/orquestra/console", () => ({ autorizar: async () => true }));
vi.mock("@/lib/aura/ledger", () => ({ reverseAura: async (_db: any, i: any) => { m.reversoes.push(i); return { ok: true }; } }));
vi.mock("@/src/lib/prisma", () => ({
  prisma: {
    pesquisaVitrine: {
      findUnique: async () => m.linha,
      update: async ({ data }: any) => { m.atualizado = data; return { ...m.linha, ...data }; },
    },
  },
}));

import { PATCH } from "./route";

const ID = "f".repeat(24);
const patch = (b: unknown) => PATCH(new Request("http://x", { method: "PATCH", body: JSON.stringify(b) }), { params: { id: ID } });
beforeEach(() => { m.atualizado = null; m.reversoes = []; });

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
