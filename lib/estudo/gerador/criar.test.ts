import { describe, expect, it } from "vitest";
import { criarEstudoGerado, liberarGeracao, limiteDiario, reservarGeracao, type GeracaoDb, type Geracao, type MapaGerado } from "./criar";
import type { Esqueleto } from "./esqueleto";
import type { NoEstudo } from "@/lib/estudo/tipos";

function fake() {
  let n = 0; const id = () => String(++n).padStart(24, "0");
  const estudos: any[] = [], usos: any[] = [];
  const db: GeracaoDb = {
    estudo: { create: async ({ data }) => { const e = { id: id(), ...data }; estudos.push(e); return e; } },
    estudoGeracaoUso: {
      create: async ({ data }) => { const u = { id: id(), createdAt: data.createdAt ?? new Date(), ...data }; usos.push(u); return u; },
      count: async ({ where }) => usos.filter((u) => u.userId === where.userId && u.createdAt >= where.createdAt.gte).length,
      delete: async ({ where }) => { usos.splice(usos.findIndex((u) => u.id === where.id), 1); return {}; },
      update: async ({ where, data }) => { const u = usos.find((x) => x.id === where.id); Object.assign(u, data); return u; },
    },
  };
  return { db, estudos, usos };
}

const esq: Esqueleto = {
  titulo: "API de pagamentos",
  fases: ["Fundamento", "Prova de conceito", "Produto", "Final"].map((t, i) => ({ titulo: t, licoes: [{ titulo: `${t} A`, objetivo: `oa${i}` }, { titulo: `${t} B`, objetivo: `ob${i}` }] })),
  partes: [{ nome: "app/", tipo: "pasta", fase: 2, filhos: [] }],
  tarefas: [{ titulo: "Entrega final", descricao: "d", criterio: "c", tipoProva: "link", peso: 3 }],
};

describe("limiteDiario", () => {
  it("padrão 2; inválido → 2; número do env vale", () => {
    expect(limiteDiario({})).toBe(2);
    expect(limiteDiario({ ESTUDO_GERADOR_POR_DIA: "abc" })).toBe(2);
    expect(limiteDiario({ ESTUDO_GERADOR_POR_DIA: "0" })).toBe(2);
    expect(limiteDiario({ ESTUDO_GERADOR_POR_DIA: "5" })).toBe(5);
  });
});

describe("reservarGeracao", () => {
  const agora = new Date("2026-12-09T12:00:00Z");
  it("2 usos nas últimas 24 h com limite 2 → null (e a tentativa não fica gravada)", async () => {
    const { db, usos } = fake();
    expect(await reservarGeracao(db, "u1", false, agora, {})).toBeTruthy();
    expect(await reservarGeracao(db, "u1", false, agora, {})).toBeTruthy();
    expect(await reservarGeracao(db, "u1", false, agora, {})).toBeNull();
    expect(usos).toHaveLength(2);
  });
  it("usos de 25 h atrás não contam", async () => {
    const { db, usos } = fake();
    usos.push({ id: "a", userId: "u1", createdAt: new Date(agora.getTime() - 25 * 3600_000) }, { id: "b", userId: "u1", createdAt: new Date(agora.getTime() - 25 * 3600_000) });
    expect(await reservarGeracao(db, "u1", false, agora, {})).toBeTruthy();
  });
  it("super-admin não tem limite", async () => {
    const { db } = fake();
    for (let i = 0; i < 10; i++) expect(await reservarGeracao(db, "dono", true, agora, {})).toBeTruthy();
  });
  it("liberar devolve a vaga (falha nossa não conta)", async () => {
    const { db } = fake();
    const a = (await reservarGeracao(db, "u1", false, agora, {}))!;
    await reservarGeracao(db, "u1", false, agora, {});
    await liberarGeracao(db, a);
    expect(await reservarGeracao(db, "u1", false, agora, {})).toBeTruthy();
  });
});

describe("criarEstudoGerado", () => {
  it("árvore = 4 fases com as lições (ids únicos), coletivo, domínio, mapa e geração; o uso aponta pro estudo", async () => {
    const { db, estudos, usos } = fake();
    const usoId = (await reservarGeracao(db, "u1", false, new Date(), {}))!;
    const r = await criarEstudoGerado(db, { userId: "u1", tema: "API", dominio: "codigo", esqueleto: esq, usoId });
    const e = estudos[0];
    const arvore = e.arvore as NoEstudo[];
    expect(arvore.map((m) => m.titulo)).toEqual(["Fundamento", "Prova de conceito", "Produto", "Final"]);
    expect(arvore.every((m) => m.tipo === "modulo" && m.filhos.every((l) => l.tipo === "licao"))).toBe(true);
    const licoes = arvore.flatMap((m) => m.filhos.map((l) => l.id));
    expect(new Set(licoes).size).toBe(8);
    expect(r).toEqual({ id: e.id, ordem: licoes });
    expect(e).toMatchObject({ ownerId: "u1", titulo: "API de pagamentos", coletivo: true, dominio: "codigo" });
    expect(e.mapa as MapaGerado).toEqual({ partes: esq.partes, tarefas: esq.tarefas });
    const g = e.geracao as Geracao;
    expect(g).toMatchObject({ estado: "gerando", total: 8, feitas: 0, falhas: 0, ordem: licoes });
    expect(g.objetivos[licoes[0]]).toBe("oa0");
    // as lições-chave (aqui sem marca do esqueleto: a escolha de ./chave) viram ids da árvore
    expect(g.chave!.length).toBeGreaterThan(0);
    expect(licoes).toEqual(expect.arrayContaining(g.chave!));
    expect(usos[0].estudoId).toBe(e.id);
  });
});
