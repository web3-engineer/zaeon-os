/** Marketplace · criar/editar/publicar o curso a partir do estudo com selo (só o autor, só com selo, um por estudo). */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { estadoParaPesquisa, criarRascunho, salvarCurso, cursoParaLeitor, type DbCursoAutor } from "./cursoAutorServer";
import { MODULOS_OK } from "./cursoAutor.test";

const AUTOR = "a".repeat(24), OUTRO = "b".repeat(24), P = "p".repeat(24);
let st: any;
const db = (): DbCursoAutor => ({
  pesquisaVitrine: { findUnique: async ({ where }) => st.pesquisas.find((p: any) => p.slug === where.slug) ?? null },
  cursoAutor: {
    findUnique: async ({ where }: any) => st.cursos.find((c: any) => (where.slug ? c.slug === where.slug : c.pesquisaId === where.pesquisaId)) ?? null,
    create: async ({ data }) => {
      if (st.cursos.some((c: any) => c.pesquisaId === data.pesquisaId || c.slug === data.slug)) throw new Error("unique");   // como o índice único do Mongo
      const r = { id: `ca${st.cursos.length}`, ...data } as any; st.cursos.push(r); return r;
    },
    update: async ({ where, data }) => { const r = st.cursos.find((c: any) => c.id === where.id); Object.assign(r, data); return r; },
  },
  compra: { count: async ({ where }: any) => st.compras.filter((c: any) => c.userId === where.userId && c.cursoAutorId === where.cursoAutorId && c.status === where.status).length },
  questProva: { findMany: async () => [] } as any,
});
const genMock = vi.fn(async () => ({ modulos: MODULOS_OK }));
const gen = genMock as any;
beforeEach(() => {
  genMock.mockClear();
  st = {
    pesquisas: [{ id: P, slug: "contas-na-solana", titulo: "Contas na Solana", contaId: AUTOR, seloVerificado: true, status: "publicada", cursoId: "solana-basico", partes: [{ tipo: "artigo", titulo: "Artigo", conteudo: "As contas…" }] }],
    cursos: [], compras: [],
  };
});

describe("criar o curso do estudo", () => {
  it("o autor do estudo com selo pode criar; o rascunho sai do agente, R$ não: US$ 10 de partida", async () => {
    expect(await estadoParaPesquisa(db(), AUTOR, "contas-na-solana")).toEqual({ podeCriar: true, curso: null });
    const r = await criarRascunho(db(), AUTOR, "contas-na-solana", { gen });
    expect(r).toEqual({ ok: true, slug: "contas-na-solana" });
    expect(st.cursos[0]).toMatchObject({ autorId: AUTOR, pesquisaId: P, cursoId: "solana-basico", precoUsd: 10, status: "rascunho" });
    expect((genMock.mock.calls[0] as any)[1]).toContain("As contas…");
  });
  it("de novo → o mesmo curso, sem chamar o agente", async () => {
    await criarRascunho(db(), AUTOR, "contas-na-solana", { gen });
    expect(await criarRascunho(db(), AUTOR, "contas-na-solana", { gen })).toEqual({ ok: true, slug: "contas-na-solana" });
    expect(genMock).toHaveBeenCalledTimes(1);
    expect(await estadoParaPesquisa(db(), AUTOR, "contas-na-solana")).toEqual({ podeCriar: false, curso: { slug: "contas-na-solana", status: "rascunho" } });
  });
  it("dois cliques ao mesmo tempo → os dois recebem o MESMO curso (o índice único segura; não vira erro 500)", async () => {
    const d = db();
    const [a, b] = await Promise.all([criarRascunho(d, AUTOR, "contas-na-solana", { gen }), criarRascunho(d, AUTOR, "contas-na-solana", { gen })]);
    expect(a).toEqual({ ok: true, slug: "contas-na-solana" });
    expect(b).toEqual({ ok: true, slug: "contas-na-solana" });
    expect(st.cursos).toHaveLength(1);
  });
  it("outro curso já usa o slug ao mesmo tempo → ganha um sufixo, não erro", async () => {
    st.pesquisas.push({ ...st.pesquisas[0], id: "q".repeat(24), slug: "contas-na-solana-2" });
    const d = db();
    const [a, b] = await Promise.all([criarRascunho(d, AUTOR, "contas-na-solana", { gen }), criarRascunho(d, AUTOR, "contas-na-solana-2", { gen })]);
    expect(a.ok && b.ok).toBe(true);
    expect(new Set(st.cursos.map((c: any) => c.slug)).size).toBe(2);
  });
  it("outra pessoa → nao_e_autor; sem selo → sem_selo; não existe → nao_existe; o agente falhou → llm", async () => {
    expect(await criarRascunho(db(), OUTRO, "contas-na-solana", { gen })).toEqual({ ok: false, code: "nao_e_autor" });
    expect((await estadoParaPesquisa(db(), OUTRO, "contas-na-solana")).podeCriar).toBe(false);
    st.pesquisas[0].seloVerificado = false;
    expect(await criarRascunho(db(), AUTOR, "contas-na-solana", { gen })).toEqual({ ok: false, code: "sem_selo" });
    expect(await criarRascunho(db(), AUTOR, "nada", { gen })).toEqual({ ok: false, code: "nao_existe" });
    st.pesquisas[0].seloVerificado = true;
    expect(await criarRascunho(db(), AUTOR, "contas-na-solana", { gen: (async () => ({})) as any })).toEqual({ ok: false, code: "llm" });
  });
});

describe("salvar e publicar", () => {
  beforeEach(async () => { await criarRascunho(db(), AUTOR, "contas-na-solana", { gen }); });
  it("preço fora de US$ 5–20 → invalido; ok → publicado", async () => {
    expect(await salvarCurso(db(), AUTOR, "contas-na-solana", { precoUsd: 25, publicar: true })).toMatchObject({ ok: false, code: "invalido" });
    expect(st.cursos[0].status).toBe("rascunho");
    expect(await salvarCurso(db(), AUTOR, "contas-na-solana", { precoUsd: 7, titulo: "Contas, do zero", publicar: true })).toEqual({ ok: true });
    expect(st.cursos[0]).toMatchObject({ status: "publicado", precoUsd: 7, titulo: "Contas, do zero" });
  });
  it("módulos editados inválidos → invalido com a mensagem; outra pessoa → nao_e_autor", async () => {
    const r = await salvarCurso(db(), AUTOR, "contas-na-solana", { modulos: [MODULOS_OK[0]] });
    expect(r).toMatchObject({ ok: false, code: "invalido" });
    expect((r as any).erro).toBeTruthy();
    expect(await salvarCurso(db(), OUTRO, "contas-na-solana", { precoUsd: 7 })).toEqual({ ok: false, code: "nao_e_autor" });
  });
});

describe("cursoParaLeitor", () => {
  beforeEach(async () => { await criarRascunho(db(), AUTOR, "contas-na-solana", { gen }); });
  it("rascunho: só o autor vê", async () => {
    expect(await cursoParaLeitor(db(), OUTRO, "contas-na-solana")).toBeNull();
    expect((await cursoParaLeitor(db(), AUTOR, "contas-na-solana"))?.souAutor).toBe(true);
  });
  it("publicado: quem não comprou vê só os títulos; quem comprou vê o estudo e a prova SEM gabarito", async () => {
    await salvarCurso(db(), AUTOR, "contas-na-solana", { publicar: true });
    const v: any = await cursoParaLeitor(db(), OUTRO, "contas-na-solana");
    expect(v.comprado).toBe(false);
    expect(v.curso.modulos[0]).toEqual({ id: "mod:0", titulo: "Módulo 1" });
    st.compras.push({ userId: OUTRO, cursoAutorId: st.cursos[0].id, status: "confirmada" });
    const c: any = await cursoParaLeitor(db(), OUTRO, "contas-na-solana");
    expect(c.comprado).toBe(true);
    expect(c.curso.modulos[0].estudo).toBeTruthy();
    expect(JSON.stringify(c.curso.modulos)).not.toMatch(/isCorrect|correta|accepted|aceitas/);
    expect(c.modulosCrus).toBeUndefined();
  });
});
