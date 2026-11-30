/** Marketplace · a prova do curso de autor: só quem COMPROU faz (o autor não se gradua no próprio curso). */
import { describe, it, expect } from "vitest";
import { licoesDoCursoComprado, trilhaLiberada } from "./provaAutor";
import { MODULOS_OK } from "./cursoAutor.test";

const AUTOR = "a".repeat(24), U = "b".repeat(24), ID = "c".repeat(24);
const db = (compras: number, status = "publicado") => ({
  cursoAutor: { findUnique: async ({ where }: any) => (where.id === ID ? { id: ID, autorId: AUTOR, slug: "s", titulo: "Contas", resumo: "", cursoId: "solana-basico", precoUsd: 10, modulos: { modulos: MODULOS_OK }, status, pesquisaId: "p" } : null) },
  compra: { count: async () => compras },
}) as any;

describe("licoesDoCursoComprado", () => {
  it("comprado → as lições (mod:0..2) e o id da trilha autor:<id>", async () => {
    const r: any = await licoesDoCursoComprado(db(1), U, `autor:${ID}`);
    expect(r).toMatchObject({ ok: true, cursoId: `autor:${ID}`, titulo: "Curso de autor: Contas" });
    expect(Object.keys(r.licoesPorNo)).toEqual(["mod:0", "mod:1", "mod:2"]);
  });
  it("não comprado / autor / rascunho / id ruim", async () => {
    expect(await licoesDoCursoComprado(db(0), U, `autor:${ID}`)).toEqual({ ok: false, code: "nao_comprado" });
    expect(await licoesDoCursoComprado(db(1), AUTOR, `autor:${ID}`)).toEqual({ ok: false, code: "autor" });
    expect(await licoesDoCursoComprado(db(1, "rascunho"), U, `autor:${ID}`)).toEqual({ ok: false, code: "nao_existe" });
    expect(await licoesDoCursoComprado(db(1), U, "autor:xyz")).toEqual({ ok: false, code: "nao_existe" });
  });
});

describe("trilhaLiberada (o catálogo pago: a trilha da Zaeon também é comprada antes da prova)", () => {
  const dbc = (n: number, onde: any[] = []) => ({ compra: { count: async ({ where }: any) => { onde.push(where); return n; } } }) as any;
  it("trilha paga sem compra → false; com compra confirmada do item forja:<id> → true", async () => {
    const onde: any[] = [];
    expect(await trilhaLiberada(dbc(0, onde), U, "outra-trilha")).toBe(false);
    expect(onde[0]).toEqual({ userId: U, itemId: "forja:outra-trilha", status: "confirmada" });
    expect(await trilhaLiberada(dbc(1), U, "outra-trilha")).toBe(true);
  });
  it("Solana Basics é grátis (pedido do dono): a prova não exige compra", async () => {
    expect(await trilhaLiberada(dbc(0), U, "solana-basico")).toBe(true);
  });
  it("um dos 7 grátis → liberada sem compra", async () => {
    expect(await trilhaLiberada(dbc(0), U, "quiz")).toBe(true);
  });
});
