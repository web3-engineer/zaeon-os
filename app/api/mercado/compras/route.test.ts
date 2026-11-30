/** GET /api/mercado/compras — itens, cursos e estudos comprados. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const m = vi.hoisted(() => ({ uid: "a".repeat(24) as string | null, compras: [] as any[], cursos: [] as any[], estudos: [] as any[] }));
vi.mock("@/src/lib/prisma", () => ({ prisma: {
  compra: { findMany: async () => m.compras },
  cursoAutor: { findMany: async () => m.cursos },
  cursoEstudo: { findMany: async () => m.estudos },
} }));
vi.mock("@/lib/studio/auth", () => ({ studioUid: async () => m.uid }));

import { GET } from "./route";
beforeEach(() => { vi.stubEnv("MARKETPLACE_DEVNET", "1"); vi.stubEnv("QUEST_PROVA", "1"); vi.stubEnv("PUBLICAR_VERIFICADO", "1"); vi.stubEnv("MENSAGENS", "1"); m.uid = "a".repeat(24); });
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/mercado/compras", () => {
  it("compras lista estudos (slugs dos cursos do estudo comprados)", async () => {
    m.compras = [{ itemId: "i1", cursoAutorId: null, cursoEstudoId: null }, { itemId: null, cursoAutorId: "c1", cursoEstudoId: null }, { itemId: null, cursoAutorId: null, cursoEstudoId: "e1" }];
    m.cursos = [{ slug: "curso-a" }]; m.estudos = [{ slug: "estudo-b" }];
    expect(await (await GET()).json()).toEqual({ itens: ["i1"], cursos: ["curso-a"], estudos: ["estudo-b"] });
  });
  it("anônimo → listas vazias", async () => {
    m.uid = null;
    expect(await (await GET()).json()).toEqual({ itens: [], cursos: [], estudos: [] });
  });
});
