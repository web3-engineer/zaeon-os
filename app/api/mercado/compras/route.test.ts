/** GET /api/mercado/compras — itens, cursos e estudos comprados. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const m = vi.hoisted(() => ({ uid: "a".repeat(24) as string | null, compras: [] as any[], cursos: [] as any[], estudos: [] as any[] }));
vi.mock("@/src/lib/prisma", () => ({ prisma: {
  compra: { findMany: async ({ where }: any) => m.compras.filter((c) => (c.userId ?? m.uid) === where.userId && (c.status ?? "confirmada") === where.status) },
  cursoAutor: { findMany: async () => m.cursos },
  cursoEstudo: { findMany: async ({ where }: any) => m.estudos.filter((e) => !e.id || where.id.in.includes(e.id)) },
  user: { findMany: async () => [{ id: "autor1", name: "Ana Dona" }] },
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
  describe("curso de estudo retirado (ESTUDO_CURSO)", () => {
    const ligar = () => { vi.stubEnv("ESTUDO_CURSO", "1"); vi.stubEnv("ESTUDO_ARTEFATO", "1"); };
    const linha = (id: string, slug: string, status: string) => ({ id, slug, titulo: `Curso ${slug}`, resumo: "r", precoUsd: 9, arvore: [], autorId: "autor1", status });
    it("quem comprou recebe o card mínimo dos comprados que não estão publicados (os publicados já vêm na vitrine)", async () => {
      ligar();
      m.compras = [{ itemId: null, cursoAutorId: null, cursoEstudoId: "e1" }, { itemId: null, cursoAutorId: null, cursoEstudoId: "e2" }];
      m.cursos = [];
      m.estudos = [linha("e1", "no-ar", "publicado"), linha("e2", "velho", "retirado")];
      const d = await (await GET()).json();
      expect(d.estudos).toEqual(["no-ar", "velho"]);
      expect(d.estudosRetirados).toHaveLength(1);
      expect(d.estudosRetirados[0]).toMatchObject({
        id: "curso-estudo-velho", titulo: "Curso velho", tipo: "curso",
        cursoEstudo: { slug: "velho", retirado: true }, selos: { revisadoPorAgentes: true },
      });
      // o card mínimo não leva a árvore nem o gabarito
      expect(JSON.stringify(d.estudosRetirados)).not.toContain("provas");
    });
    it("quem não comprou nunca vê um retirado", async () => {
      ligar();
      m.compras = [{ userId: "b".repeat(24), itemId: null, cursoAutorId: null, cursoEstudoId: "e2" }, { itemId: null, cursoAutorId: null, cursoEstudoId: "e2", status: "pendente" }];
      m.estudos = [linha("e2", "velho", "retirado")];
      const d = await (await GET()).json();
      expect(d.estudos).toEqual([]);
      expect(d.estudosRetirados).toEqual([]);
    });
    it("flag desligada: sem estudosRetirados", async () => {
      m.compras = [{ itemId: null, cursoAutorId: null, cursoEstudoId: "e2" }];
      m.estudos = [linha("e2", "velho", "retirado")];
      expect((await (await GET()).json()).estudosRetirados).toBeUndefined();
    });
  });
  it("anônimo → listas vazias", async () => {
    m.uid = null;
    expect(await (await GET()).json()).toEqual({ itens: [], cursos: [], estudos: [] });
  });
});
