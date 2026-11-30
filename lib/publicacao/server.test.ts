/** P4 · iniciar o exame: dono do trabalho, trilha, elegibilidade, 3/24 h, perguntas do modelo, chat do Examiner. */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { iniciarExame, modulosDaTrilha } from "./server";

const U = "a".repeat(24), OUTRO = "b".repeat(24), W = "c".repeat(24);
const TEXTO = "As contas da Solana guardam lamports e dados; só o programa dono escreve. ".repeat(12);
let st: any;
const db = () => ({
  researchWork: { findFirst: async ({ where }: any) => st.works.find((w: any) => w.id === where.id && w.userId === where.userId) ?? null },
  pedidoEstudo: {
    findUnique: async ({ where }: any) => st.pedidos.find((p: any) => p.slug === where.slug) ?? null,
    findFirst: async ({ where }: any) => st.pedidos.find((p: any) => p.status === where.status && p.responsavelId === where.responsavelId && p.cursoId === where.cursoId) ?? null,
  },
  questProva: { findMany: async ({ where }: any) => st.provas.filter((p: any) => p.userId === where.userId && p.cursoId === where.cursoId && p.aprovado === where.aprovado) },
  exameAutor: {
    count: async ({ where }: any) => st.exames.filter((x: any) => x.userId === where.userId && (where.workId === undefined || x.workId === where.workId) && x.createdAt >= where.createdAt.gte).length,
    updateMany: async ({ where, data }: any) => { let n = 0; for (const x of st.exames) if (x.userId === where.userId && (where.workId === undefined || x.workId === where.workId) && x.status === where.status && (where.id?.not === undefined || x.id !== where.id.not)) { Object.assign(x, data); n++; } return { count: n }; },
    create: async ({ data }: any) => { await Promise.resolve(); const r = { id: `e${st.exames.length}`, createdAt: st.agora, ...data }; st.exames.push(r); return r; },
    update: async ({ where, data }: any) => { const r = st.exames.find((x: any) => x.id === where.id); Object.assign(r, data); return r; },
    delete: async ({ where }: any) => { st.exames = st.exames.filter((x: any) => x.id !== where.id); return {}; },
  },
  canal: {
    findMany: async ({ where }: any) => st.canais.filter((c: any) => c.ownerId === where.ownerId && c.dmAgente === where.dmAgente),
    create: async ({ data }: any) => { const r = { id: `k${st.canais.length}`, createdAt: new Date(), ...data }; st.canais.push(r); return r; },
    delete: async () => ({}),
    updateMany: async () => ({ count: 1 }),
  },
  canalMensagem: { create: async ({ data }: any) => { const r = { id: `m${st.msgs.length}`, createdAt: new Date(), ...data }; st.msgs.push(r); return r; } },
}) as any;
const PERGUNTAS = ["p1?", "p2?", "p3?", "p4?"];
let gen: any, publicar: any;
const deps = () => ({ gen, publicar });
const todos = () => modulosDaTrilha("solana-basico")!.map((m) => ({ userId: U, cursoId: "solana-basico", noId: m.id, aprovado: true }));

beforeEach(() => {
  vi.stubEnv("QUEST_PROVA", "1");
  st = { agora: new Date("2026-11-28T12:00:00Z"), works: [{ id: W, userId: U, title: "Contas na Solana", content: TEXTO, secoes: null }], pedidos: [], provas: [], exames: [], canais: [], msgs: [] };
  gen = vi.fn(async () => ({ perguntas: PERGUNTAS }));
  publicar = vi.fn(async () => {});
});

describe("modulosDaTrilha", () => {
  it("os 10 módulos da Solana, com título", () => {
    const m = modulosDaTrilha("solana-basico")!;
    expect(m).toHaveLength(10);
    expect(m[0]).toEqual({ id: "mod:0", titulo: "O que uma blockchain resolve" });
  });
});

describe("iniciarExame", () => {
  it("trabalho de outra pessoa → nao_existe, sem escrever nada", async () => {
    const r = await iniciarExame(db(), { userId: OUTRO, workId: W, agora: st.agora }, deps());
    expect(r).toEqual({ ok: false, code: "nao_existe" });
    expect(st.exames).toHaveLength(0);
  });
  it("8/10 módulos → nao_elegivel com os 2 que faltam, e o modelo nem é chamado", async () => {
    st.provas = todos().slice(0, 8);
    const r = await iniciarExame(db(), { userId: U, workId: W, agora: st.agora }, deps());
    expect(r).toMatchObject({ ok: false, code: "nao_elegivel", cursoId: "solana-basico" });
    expect((r as any).faltam.map((f: any) => f.id)).toEqual(["mod:8", "mod:9"]);
    expect(gen).not.toHaveBeenCalled();
  });
  it("texto curto → texto_curto; tema sem trilha → sem_trilha", async () => {
    st.provas = todos();
    st.works[0].content = "curto";
    expect((await iniciarExame(db(), { userId: U, workId: W, agora: st.agora }, deps())).ok).toBe(false);
    st.works[0] = { id: W, userId: U, title: "Receita de bolo", content: "bolo de cenoura ".repeat(60), secoes: null };
    expect(await iniciarExame(db(), { userId: U, workId: W, agora: st.agora }, deps())).toEqual({ ok: false, code: "sem_trilha" });
  });
  it("4º exame em 24 h → limite", async () => {
    st.provas = todos();
    for (let i = 0; i < 3; i++) st.exames.push({ id: `x${i}`, userId: U, workId: W, status: "reprovado", createdAt: st.agora });
    expect(await iniciarExame(db(), { userId: U, workId: W, agora: st.agora }, deps())).toEqual({ ok: false, code: "limite" });
  });
  it("modelo devolveu lixo → llm, sem exame", async () => {
    st.provas = todos();
    gen = vi.fn(async () => ({ perguntas: ["só uma"] }));
    expect(await iniciarExame(db(), { userId: U, workId: W, agora: st.agora }, deps())).toEqual({ ok: false, code: "llm" });
    expect(st.exames).toHaveLength(0);
  });
  it("caminho feliz: 1 exame com 4 perguntas, chat do Examiner criado, intro + pergunta 1 postadas", async () => {
    st.provas = todos();
    const r = await iniciarExame(db(), { userId: U, workId: W, agora: st.agora }, deps());
    expect(r).toEqual({ ok: true, canalId: "k0", exameId: "e0" });
    expect(st.exames[0]).toMatchObject({ userId: U, workId: W, cursoId: "solana-basico", canalId: "k0", status: "em_andamento", perguntas: PERGUNTAS });
    expect(st.canais[0]).toMatchObject({ dmAgente: "examiner" });
    expect(st.msgs.map((m: any) => m.texto)).toEqual([expect.stringContaining("Contas na Solana"), "Pergunta 1 de 4: p1?"]);
    expect(st.msgs.every((m: any) => m.autorId === "examiner")).toBe(true);
  });
  it("já havia um exame aberto do mesmo trabalho → ele vira cancelado", async () => {
    st.provas = todos();
    st.exames.push({ id: "velho", userId: U, workId: W, status: "em_andamento", createdAt: new Date("2026-11-27T00:00:00Z") });
    await iniciarExame(db(), { userId: U, workId: W, agora: st.agora }, deps());
    expect(st.exames.find((x: any) => x.id === "velho").status).toBe("cancelado");
  });
  it("veio de um pedido: a trilha é a do pedido e o exame guarda o pedidoId", async () => {
    st.provas = todos();
    st.works[0].title = "Estudo qualquer";
    st.pedidos.push({ id: "p".repeat(24), slug: "solana-zero", cursoId: "solana-basico", status: "aberto" });
    await iniciarExame(db(), { userId: U, workId: W, pedidoSlug: "solana-zero", agora: st.agora }, deps());
    expect(st.exames[0].pedidoId).toBe("p".repeat(24));
  });
});

describe("revisão P4", () => {
  it("guarda o hash do texto examinado, o resumo e o nicho do modal", async () => {
    st.provas = todos();
    await iniciarExame(db(), { userId: U, workId: W, resumo: "Resumo", nicho: "blockchain", agora: st.agora }, deps());
    const { hashDoTexto, textoDoTrabalho } = await import("./exame");
    expect(st.exames[0]).toMatchObject({ textoHash: hashDoTexto(textoDoTrabalho(st.works[0])), resumo: "Resumo", nicho: "blockchain" });
  });
  it("pedido de outra pessoa já fechado, ou assumido por OUTRO → pedido_invalido", async () => {
    st.provas = todos();
    st.pedidos.push({ id: "p".repeat(24), slug: "fechado", cursoId: "solana-basico", status: "publicado" });
    st.pedidos.push({ id: "q".repeat(24), slug: "de-outro", cursoId: "solana-basico", status: "assumido", responsavelId: OUTRO });
    expect(await iniciarExame(db(), { userId: U, workId: W, pedidoSlug: "fechado", agora: st.agora }, deps())).toEqual({ ok: false, code: "pedido_invalido" });
    expect(await iniciarExame(db(), { userId: U, workId: W, pedidoSlug: "de-outro", agora: st.agora }, deps())).toEqual({ ok: false, code: "pedido_invalido" });
  });
  it("pedido de uma trilha que não é a do tema do trabalho → pedido_invalido", async () => {
    st.provas = todos();
    st.works[0] = { id: W, userId: U, title: "Receita de bolo", content: "bolo de cenoura ".repeat(60), secoes: null };
    st.pedidos.push({ id: "p".repeat(24), slug: "solana", cursoId: "solana-basico", status: "aberto" });
    expect(await iniciarExame(db(), { userId: U, workId: W, pedidoSlug: "solana", agora: st.agora }, deps())).toEqual({ ok: false, code: "pedido_invalido" });
  });
  it("o pedido que EU assumi entra sozinho no exame", async () => {
    st.provas = todos();
    st.pedidos.push({ id: "h".repeat(24), slug: "meu", cursoId: "solana-basico", status: "assumido", responsavelId: U });
    await iniciarExame(db(), { userId: U, workId: W, agora: st.agora }, deps());
    expect(st.exames[0].pedidoId).toBe("h".repeat(24));
  });
  it("limite atômico: 6 inícios em paralelo → no máximo 3 exames ficam", async () => {
    st.provas = todos();
    await Promise.all(Array.from({ length: 6 }, () => iniciarExame(db(), { userId: U, workId: W, agora: st.agora }, deps())));
    expect(st.exames.filter((x: any) => x.status !== "removido").length).toBeLessThanOrEqual(3);
  });
  it("limite por pessoa (vários trabalhos): 6 exames em 24 h no total", async () => {
    st.provas = todos();
    for (let i = 0; i < 6; i++) st.exames.push({ id: `x${i}`, userId: U, workId: `w${i}`, status: "reprovado", createdAt: st.agora });
    expect(await iniciarExame(db(), { userId: U, workId: W, agora: st.agora }, deps())).toEqual({ ok: false, code: "limite" });
  });
  it("modelo falhou → a tentativa não conta (a linha preparada sai)", async () => {
    st.provas = todos();
    gen = vi.fn(async () => ({ perguntas: [] }));
    await iniciarExame(db(), { userId: U, workId: W, agora: st.agora }, deps());
    expect(st.exames).toHaveLength(0);
  });
  it("um exame aberto de OUTRO trabalho no mesmo chat também é cancelado", async () => {
    st.provas = todos();
    st.exames.push({ id: "velho", userId: U, workId: "outro", status: "em_andamento", createdAt: new Date("2026-11-28T11:00:00Z") });
    await iniciarExame(db(), { userId: U, workId: W, agora: st.agora }, deps());
    expect(st.exames.find((x: any) => x.id === "velho").status).toBe("cancelado");
  });
});
