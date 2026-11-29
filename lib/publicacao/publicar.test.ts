/** P4 · publicar com selo: pesquisa verificada, pedido fechado, credencial, AURA, aviso a quem pediu — e idempotente. */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { publicarVerificado } from "./publicar";
import { pesquisaParaUI } from "@/lib/estudos/pesquisas";

const U = "a".repeat(24), OUTRA = "b".repeat(24), W = "c".repeat(24), P = "d".repeat(24);
const TEXTO = "As contas da Solana guardam lamports e dados; só o programa dono escreve neles. ".repeat(10);
let st: any;
const db = () => ({
  researchWork: { findFirst: async ({ where }: any) => st.works.find((w: any) => w.id === where.id && w.userId === where.userId) ?? null },
  pesquisaVitrine: {
    findFirst: async ({ where }: any) => st.pesquisas.find((p: any) => p.workId === where.workId && p.contaId === where.contaId) ?? null,
    findUnique: async ({ where }: any) => st.pesquisas.find((p: any) => p.slug === where.slug) ?? null,
    create: async ({ data }: any) => { const r = { id: `pv${st.pesquisas.length}`, ...data }; st.pesquisas.push(r); return r; },
    update: async ({ where, data }: any) => { const r = st.pesquisas.find((p: any) => p.id === where.id); Object.assign(r, data); return r; },
  },
  pedidoEstudo: {
    findUnique: async ({ where }: any) => st.pedidos.find((p: any) => (where.id ? p.id === where.id : p.slug === where.slug)) ?? null,
    findFirst: async ({ where }: any) => st.pedidos.find((p: any) => p.chave === where.chave && p.status === where.status) ?? null,
    count: async () => 0,
    create: async ({ data }: any) => { const r = { id: `pe${st.pedidos.length}`, apoiadores: [], status: "aberto", ...data }; st.pedidos.push(r); return r; },
    update: async ({ where, data }: any) => { const r = st.pedidos.find((p: any) => p.id === where.id); Object.assign(r, data); return r; },
    updateMany: async () => ({ count: 1 }),
  },
}) as any;
const exame = (over: any = {}) => ({ id: "e".repeat(24), userId: U, workId: W, pedidoId: null, cursoId: "solana-basico", canalId: "k", status: "aprovado", perguntas: [], respostas: [], notas: [2, 2, 2, 1], comentarios: [], createdAt: new Date(), ...over });
let emitir: any, grant: any, avisar: any;
const deps = () => ({ emitir, grant, avisarQuemPediu: avisar, slugLivre: async (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") });
const agora = new Date("2026-11-28T12:00:00Z");

beforeEach(() => {
  st = { works: [{ id: W, userId: U, title: "Contas na Solana", content: TEXTO, workType: "artigo", secoes: null }], pesquisas: [], pedidos: [] };
  emitir = vi.fn(async () => null); grant = vi.fn(async () => ({ ok: true })); avisar = vi.fn(async () => {});
});

describe("publicarVerificado", () => {
  it("publica a pesquisa com selo, credencial e AURA; sem pedido, cria um e fecha", async () => {
    const r = await publicarVerificado(db(), { exame: exame(), userId: U, nomeAutor: "Ana", agora }, deps());
    expect(r).toEqual({ slug: "contas-na-solana" });
    expect(st.pesquisas[0]).toMatchObject({ slug: "contas-na-solana", status: "publicada", seloVerificado: true, cursoId: "solana-basico", exameId: "e".repeat(24), contaId: U, workId: W, autor: "Ana", motivo: null, origem: "usuario" });
    expect(st.pedidos[0]).toMatchObject({ status: "publicado", pesquisaId: "pv0" });
    expect(grant).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ userId: U, source: "study_published", refId: "pv0" }));
    expect(emitir).toHaveBeenCalledWith(U, expect.objectContaining({ type: "study-published", refId: "pv0", title: "Contas na Solana" }));
    expect(avisar).not.toHaveBeenCalled();
  });
  it("chamado duas vezes → uma pesquisa só (atualiza), mesma credencial", async () => {
    await publicarVerificado(db(), { exame: exame(), userId: U, nomeAutor: "Ana", agora }, deps());
    await publicarVerificado(db(), { exame: exame(), userId: U, nomeAutor: "Ana", agora }, deps());
    expect(st.pesquisas).toHaveLength(1);
    expect(emitir.mock.calls.map((c: any) => c[1].refId)).toEqual(["pv0", "pv0"]);
  });
  it("veio de um pedido de outra pessoa → fecha esse pedido e avisa quem pediu", async () => {
    st.pedidos.push({ id: P, slug: "solana-zero", autorId: OUTRA, titulo: "Solana do zero", status: "aberto", apoiadores: [] });
    await publicarVerificado(db(), { exame: exame({ pedidoId: P }), userId: U, nomeAutor: "Ana", agora }, deps());
    expect(st.pedidos[0]).toMatchObject({ status: "publicado", pesquisaId: "pv0" });
    expect(avisar).toHaveBeenCalledWith(expect.objectContaining({ id: P, autorId: OUTRA }), "contas-na-solana");
  });
  it("trabalho apagado/de outra pessoa → null, nada publicado", async () => {
    expect(await publicarVerificado(db(), { exame: exame({ userId: OUTRA }), userId: OUTRA, nomeAutor: "X", agora }, deps())).toBeNull();
    expect(st.pesquisas).toHaveLength(0);
  });
});

describe("pesquisaParaUI · selo", () => {
  const base = { slug: "s", titulo: "T", resumo: "", nicho: "", tags: [], raridade: "comum", autor: "Ana", validadores: 0, partes: [] };
  it("verificada → selos.autorVerificado com o nome da trilha; normal → sem", () => {
    expect(pesquisaParaUI({ ...base, seloVerificado: true, cursoId: "solana-basico" }).selos.autorVerificado).toBe("Solana Blockchain Basics");
    expect(pesquisaParaUI(base).selos.autorVerificado).toBeUndefined();
  });
});
