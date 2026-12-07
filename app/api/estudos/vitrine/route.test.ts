/** /api/estudos/vitrine · os cursos de ESTUDO revisado entram ao lado dos de autor só com a flag do curso do estudo. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const db = vi.hoisted(() => ({
  itemVitrine: { findMany: vi.fn(async () => []) },
  pesquisaVitrine: { findMany: vi.fn(async () => []) },
  vitrineAjuste: { findMany: vi.fn(async () => []) },
  cursoAutor: { findMany: vi.fn(async () => []) },
  cursoEstudo: { findMany: vi.fn(async (_a: unknown) => [] as unknown[]) },
  user: { findMany: vi.fn(async () => [{ id: "d".repeat(24), name: "Ana Dona" }]) },
}));
vi.mock("@/src/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/estudos/vitrineSkills", () => ({ itensDasSkillsDoDisco: () => [] }));
vi.mock("@/lib/estudos/pesquisasDb", () => ({ comContas: async (l: unknown[]) => l }));

import { GET } from "./route";

const LINHA = {
  id: "c".repeat(24), estudoId: "e".repeat(24), autorId: "d".repeat(24), slug: "fisica-x7k2", titulo: "Física", resumo: "r", precoUsd: 9,
  arvore: [{ id: "m1", tipo: "modulo", titulo: "M", filhos: [{ id: "l1", tipo: "licao", titulo: "L", filhos: [] }] }], provas: {}, versao: 1, status: "publicado",
};
const ligar = (curso = true) => {
  for (const k of ["MARKETPLACE_DEVNET", "QUEST_PROVA", "PUBLICAR_VERIFICADO", "MENSAGENS", "ESTUDO_ARTEFATO"]) vi.stubEnv(k, "1");
  vi.stubEnv("ESTUDO_CURSO", curso ? "1" : "0");
};

beforeEach(() => { db.cursoEstudo.findMany.mockReset(); db.cursoEstudo.findMany.mockResolvedValue([LINHA]); });
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/estudos/vitrine · cursos do estudo", () => {
  it("ligada: os publicados (100, mais novos primeiro) viram cards com o selo dos agentes e o nome do autor", async () => {
    ligar();
    const d = await (await GET()).json();
    const c = d.itens.find((i: { id: string }) => i.id === "curso-estudo-fisica-x7k2");
    expect(c).toMatchObject({ autor: "Ana Dona", precoUsd: 9, cursoEstudo: { slug: "fisica-x7k2" }, selos: { revisadoPorAgentes: true } });
    expect(db.cursoEstudo.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: "publicado" }, orderBy: { criadoEm: "desc" }, take: 100 }));
  });
  it("flag do curso do estudo desligada: nem pergunta ao banco", async () => {
    ligar(false);
    const d = await (await GET()).json();
    expect(d.itens.some((i: { id: string }) => i.id.startsWith("curso-estudo-"))).toBe(false);
    expect(db.cursoEstudo.findMany).not.toHaveBeenCalled();
  });
  it("o banco dos cursos do estudo falha: o resto da vitrine continua", async () => {
    ligar();
    db.cursoEstudo.findMany.mockRejectedValue(new Error("fora"));
    const r = await GET();
    expect(r.status).toBe(200);
    expect((await r.json()).itens.some((i: { id: string }) => i.id.startsWith("curso-estudo-"))).toBe(false);
  });
});
