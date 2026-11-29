import { describe, expect, it } from "vitest";
import { anexarArtefato, salvarDoTurno, tipoDoKind, type SalvarDb } from "./salvar";
import type { EstudoDb } from "./server";

const ARV = [{ id: "m1", tipo: "modulo", titulo: "M", filhos: [{ id: "l1", tipo: "licao", titulo: "L", filhos: [] }] }];
const MERMAID = "```mermaid\ngraph TD\n  A --> B\n```";

function fake(conv: any, membros: any[] = []) {
  const arqs: any[] = []; let n = 0;
  const estudo = { id: "e1", ownerId: "dono", titulo: "T", arvore: ARV, rev: 0, status: "rascunho", createdAt: new Date(), updatedAt: new Date() };
  const db = {
    estudo: { findUnique: async () => estudo },
    estudoMembro: { findUnique: async ({ where }: any) => membros.find((m) => m.userId === where.estudoId_userId.userId) ?? null },
    estudoArquivo: {
      findFirst: async ({ where }: any) => arqs.find((a) => a.chave === where.chave) ?? null,
      findMany: async ({ where }: any) => arqs.filter((a) => a.noId === where.noId),
      create: async ({ data }: any) => { const a = { id: String(++n), createdAt: new Date(), ...data }; arqs.push(a); return a; },
    },
    conversation: { findFirst: async () => conv },
  } as unknown as SalvarDb;
  return { db, arqs };
}
const answer = (extra: any = {}) => ({ nucleo: MERMAID, desenvolvimento: "", ...extra }) as any;

describe("salvarDoTurno", () => {
  it("conversa sem estudo → nada gravado", async () => {
    const f = fake({ estudoId: null, noId: null });
    expect(await salvarDoTurno(f.db, { userId: "dono", scopeId: "s", prompt: "", answer: answer() })).toEqual({ temEstudo: false, salvos: 0 });
    expect(f.arqs).toHaveLength(0);
  });
  it("conversa inexistente → temEstudo false", async () => {
    const f = fake(null);
    expect((await salvarDoTurno(f.db, { userId: "dono", scopeId: "s", prompt: "", answer: answer() })).temEstudo).toBe(false);
  });
  it("noId órfão → salvos 0", async () => {
    const f = fake({ estudoId: "e1", noId: "sumiu" });
    expect(await salvarDoTurno(f.db, { userId: "dono", scopeId: "s", prompt: "", answer: answer() })).toEqual({ temEstudo: true, salvos: 0 });
  });
  it("leitor não grava", async () => {
    const f = fake({ estudoId: "e1", noId: "l1" }, [{ userId: "le", papel: "leitor" }]);
    expect(await salvarDoTurno(f.db, { userId: "le", scopeId: "s", prompt: "", answer: answer() })).toEqual({ temEstudo: true, salvos: 0 });
    expect(f.arqs).toHaveLength(0);
  });
  it("tudo certo grava no nó com a chave; 2x não duplica", async () => {
    const f = fake({ estudoId: "e1", noId: "l1" });
    const r = await salvarDoTurno(f.db, { userId: "dono", scopeId: "s", prompt: "", answer: answer() });
    expect(r).toEqual({ temEstudo: true, salvos: 1 });
    expect(f.arqs[0]).toMatchObject({ noId: "l1", tipo: "diagrama", origem: "chat", autorId: "dono", conversaId: "s" });
    expect(f.arqs[0].chave).toMatch(/^turno:s:[0-9a-f]{40}$/);
    const r2 = await salvarDoTurno(f.db, { userId: "dono", scopeId: "s", prompt: "", answer: answer() });
    expect(r2.salvos).toBe(0);
    expect(f.arqs).toHaveLength(1);
  });
  it("tcc.workId vira documento com ref.research", async () => {
    const f = fake({ estudoId: "e1", noId: "l1" });
    await salvarDoTurno(f.db, { userId: "dono", scopeId: "s", prompt: "", answer: answer({ nucleo: "", tcc: { workId: "w1", titulo: "Meu TCC" } }) });
    expect(f.arqs[0]).toMatchObject({ tipo: "documento", nome: "Meu TCC", ref: { research: "w1" }, chave: "research:w1" });
  });
});

describe("salvarDoTurno — texto longo", () => {
  it("6000 chars com mermaid depois do 4500 → diagrama e texto inteiro", async () => {
    const f = fake({ estudoId: "e1", noId: "l1" });
    const texto = "## Longo\n" + "palavra ".repeat(560) + "\n\n" + MERMAID + "\n\n" + "final ".repeat(250);
    expect(texto.length).toBeGreaterThan(6000 - 100);
    await salvarDoTurno(f.db, { userId: "dono", scopeId: "s", prompt: "", answer: answer({ nucleo: "", desenvolvimento: texto }) });
    expect(f.arqs.map((x) => x.tipo).sort()).toEqual(["diagrama", "texto"]);
    expect(f.arqs.find((x) => x.tipo === "texto").conteudo).toContain("final final");
    expect(f.arqs.find((x) => x.tipo === "texto").conteudo.length).toBeGreaterThan(5000);
  });
});

describe("anexarArtefato", () => {
  const a = { userId: "dono", surface: "estudos", scopeId: "s", bloco: { studioKind: "diagram", artifactId: "art1", title: "Meu diagrama" } };
  it("diagram → tipo diagrama com ref.studio; 2x → 1 arquivo", async () => {
    const f = fake({ estudoId: "e1", noId: "l1" });
    expect(await anexarArtefato(f.db, a)).toBe(true);
    await anexarArtefato(f.db, a);
    expect(f.arqs).toHaveLength(1);
    // o kind do Studio vai junto: é ele que reabre o artefato do jeito certo (guia, flashcards… viram "documento")
    expect(f.arqs[0]).toMatchObject({ tipo: "diagrama", nome: "Meu diagrama", ref: { studio: "art1", kind: "diagram" }, chave: "studio:art1" });
  });
  it("sem lição → false", async () => {
    expect(await anexarArtefato(fake({ estudoId: "e1", noId: null }).db, a)).toBe(false);
  });
  it("tipoDoKind", () => {
    expect([tipoDoKind("diagram"), tipoDoKind("aula"), tipoDoKind("image"), tipoDoKind("anatomia"), tipoDoKind("doc")]).toEqual(["diagrama", "aula", "imagem", "imagem", "documento"]);
  });
});
