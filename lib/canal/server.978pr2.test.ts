/**
 * #978 PR 2 — o que a tela recebe de cada mensagem (paraWire) e o trecho da respondida (comRespostas).
 * Sessão e banco mockados (o módulo de verdade puxa a autenticação).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const A = "a".repeat(24), B = "b".repeat(24), CANAL = "d".repeat(24);
const st: any = { buscas: [], banco: [] };
vi.mock("next-auth", () => ({ getServerSession: async () => null }));
vi.mock("@/src/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/src/lib/prisma", () => ({
  prisma: {
    canalMensagem: { findMany: async ({ where }: any) => { st.buscas.push(where); return st.banco.filter((m: any) => where.id.in.includes(m.id) && m.canalId === where.canalId); } },
    user: { findMany: async ({ where }: any) => where.id.in.map((id: string) => ({ id, name: id === B ? "Martinez" : "Outro", image: null })) },
  },
}));

import { paraWire, comRespostas } from "./server";

const gente = new Map([[A, { id: A, nome: "Giulia", avatar: null }]]);
const m = (id: string, o: object = {}) => ({ id, canalId: CANAL, autorTipo: "humano", autorId: A, texto: `texto ${id}`, mencoes: ["aura"], createdAt: new Date("2026-12-15T10:00:00Z"), ...o });
const ID = (n: number) => String(n).repeat(24);

beforeEach(() => { st.buscas = []; st.banco = []; });

describe("paraWire (#978 PR 2)", () => {
  it("mensagem antiga (sem os campos novos) sai igual a antes", () => {
    const w = paraWire(m(ID(1)), gente, []);
    expect(w).not.toHaveProperty("apagada");
    expect(w).not.toHaveProperty("editada");
    expect(w).not.toHaveProperty("reacoes");
    expect(w.texto).toBe(`texto ${ID(1)}`);
  });
  it("apagada para todos: o texto e as menções NÃO vão para a tela", () => {
    const w = paraWire(m(ID(1), { apagadaEm: new Date(), editadaEm: new Date(), reacoes: { "👍": [B] } }), gente, []);
    expect(w).toMatchObject({ apagada: true, texto: "", mencoes: [] });
    expect(w).not.toHaveProperty("reacoes");
  });
  it("editada e reações (lixo no banco é ignorado)", () => {
    const w = paraWire(m(ID(1), { editadaEm: new Date(), reacoes: { "👍": [B], "🐍": [A] } }), gente, []);
    expect(w.editada).toBe(true);
    expect(w.reacoes).toEqual([{ emoji: "👍", quem: [B] }]);
  });
});

describe("comRespostas (#978 PR 2, item 7)", () => {
  it("respondida na mesma página: não vai ao banco", async () => {
    const rows = [m(ID(1)), m(ID(2), { respondeA: ID(1) })];
    const out = await comRespostas(rows, rows.map((r) => paraWire(r, gente, [])), gente, []);
    expect(out[1].respondeA).toEqual({ id: ID(1), autorId: A, autorNome: "Giulia", texto: `texto ${ID(1)}` });
    expect(out[0]).not.toHaveProperty("respondeA");
    expect(st.buscas).toHaveLength(0);
  });
  it("respondida mais antiga: busca de uma vez, só nesta conversa, com o nome de quem escreveu", async () => {
    st.banco = [m(ID(3), { autorId: B }), { ...m(ID(4)), canalId: "e".repeat(24) }];
    const rows = [m(ID(5), { respondeA: ID(3) }), m(ID(6), { respondeA: ID(4) })];
    const out = await comRespostas(rows, rows.map((r) => paraWire(r, gente, [])), gente, []);
    expect(st.buscas).toEqual([{ id: { in: [ID(3), ID(4)] }, canalId: CANAL }]);
    expect(out[0].respondeA).toEqual({ id: ID(3), autorId: B, autorNome: "Martinez", texto: `texto ${ID(3)}` });
    // a de outra conversa não vaza: vira "Mensagem apagada"
    expect(out[1].respondeA).toEqual({ id: ID(4), autorNome: "", texto: "Mensagem apagada", apagada: true });
  });
  it("respondida apagada para todos: o trecho diz 'Mensagem apagada'", async () => {
    const rows = [m(ID(1), { apagadaEm: new Date() }), m(ID(2), { respondeA: ID(1) })];
    const out = await comRespostas(rows, rows.map((r) => paraWire(r, gente, [])), gente, []);
    expect(out[1].respondeA).toEqual({ id: ID(1), autorId: A, autorNome: "Giulia", texto: "Mensagem apagada", apagada: true });
  });
});
