/**
 * #991 PR 2 — a rota de mandar mensagem: @pessoa (item 8) e PDF anexado (item 13).
 *   - só fica marcada a pessoa da conversa que veio na lista E tem o @Nome no texto (nunca quem escreveu)
 *   - o PDF só vale se foi esta pessoa que subiu NESTA conversa; sem legenda, o texto é "📎 nome" e nenhum agente responde
 * Prisma/sessão/Pusher/fila/anexos mockados.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24), CANAL = "d".repeat(24);
const PDF1 = "1".repeat(24), PDF_OUTRO = "2".repeat(24);
const st: any = {};

vi.mock("@/lib/canal/server", () => ({
  isObjectId: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v),
  prisma: {
    canal: {
      findUnique: async ({ where }: any) => (where.id === st.canal?.id ? st.canal : null),
      updateMany: async () => ({ count: 1 }),
    },
    canalMensagem: {
      create: async ({ data }: any) => { const r = { id: "m1", createdAt: new Date("2026-12-20T00:00:00Z"), ...data }; st.criadas.push(r); return r; },
      findMany: async () => [...st.historico].reverse(),
      findFirst: async () => null,
    },
  },
  sessaoUsuario: async () => st.user,
  exigirFlag: () => null,
  agentesDoCanal: async () => [{ agentKey: "aura", nome: "Aura", avatarUrl: null }],
  pessoas: async (ids: string[]) => new Map(ids.filter((id) => [A, B, C].includes(id)).map((id) => [id, { id, nome: id === A ? "Giulia" : id === B ? "Martinez" : "Ana Clara", avatar: null }])),
}));
vi.mock("@/lib/canal/atomico", () => ({ atualizarAgentes: async () => null }));
vi.mock("@/lib/canal/realtime", async () => {
  const real = await vi.importActual<typeof import("@/lib/canal/realtime")>("@/lib/canal/realtime");
  return { ...real, publicarPusher: async (c: string, ev: string, p: unknown) => { st.publicados.push([c, ev, p]); } };
});
vi.mock("@/lib/mensagens/aoVivo.server", () => ({ avisarQueChegou: async () => undefined }));
vi.mock("@/lib/canal/queue", () => ({
  dispararTurnos: async (jobs: any[]) => { st.disparos.push(...jobs); return jobs.map(() => "inline"); },
  depsReais: async () => ({}),
}));
// o PDF que A subiu nesta conversa; o outro é de outra conversa (não volta)
vi.mock("@/lib/mensagens/anexosServidor", () => ({
  meusAnexos: async (ids: string[], canalId: string, autorId: string) => {
    st.pedidosAnexo.push({ ids, canalId, autorId });
    return ids.flatMap((i) => (i === PDF1 && canalId === CANAL && autorId === A ? [{ id: PDF1, nome: "Resumo.pdf", bytes: 480_000, paginas: 3 }] : []));
  },
}));

import { POST } from "./route";

const req = (body: unknown) => new Request("http://x/api/canal/x/mensagem", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const user = (id: string) => ({ id, name: "Giulia", image: null, email: "e@x", role: null });
const grupo = () => ({ id: CANAL, ownerId: A, titulo: "Turma", acesso: "turma", membros: [B, C], agentes: ["aura"] });

beforeEach(() => {
  Object.assign(st, { canal: grupo(), user: user(A), criadas: [], disparos: [], publicados: [], historico: [], pedidosAnexo: [] });
});

describe("#991 PR 2 · item 8: @pessoa", () => {
  it("marca quem veio na lista e tem o @Nome no texto; ignora quem apagou o @, quem não é da conversa e eu mesma", async () => {
    const FORA = "f".repeat(24);
    const r = await POST(req({ texto: "@Martinez e @Ana Clara, bora?", mencionados: [B, C, FORA, A, "lixo"] }), { params: { id: CANAL } });
    expect(r.status).toBe(201);
    expect(st.criadas[0].mencionados).toEqual([B, C]);
    expect((await r.json()).mensagem.mencionados).toEqual([B, C]);
    // escolheu na lista mas tirou o @ do texto: não marca
    st.criadas = [];
    await POST(req({ texto: "Martinez, bora?", mencionados: [B] }), { params: { id: CANAL } });
    expect(st.criadas[0].mencionados).toBeUndefined();
  });
  it("@agente continua chamando o agente (o de sempre)", async () => {
    await POST(req({ texto: "@aura me ajuda", mencionados: [] }), { params: { id: CANAL } });
    expect(st.criadas[0].mencoes).toEqual(["aura"]);
    expect(st.disparos.map((d: any) => d.agentKey)).toEqual(["aura"]);
  });
});

describe("#991 PR 2 · item 13: PDF na mensagem", () => {
  it("sem legenda: o texto é \"📎 nome\", o PDF vai junto e nenhum agente responde (antes ia \"Leia o que anexei…\")", async () => {
    st.historico = [{ autorTipo: "agente", autorId: "aura", texto: "oi" }]; // a Aura falou por último: sem o PDF, ela responderia
    const r = await POST(req({ texto: "", anexos: [PDF1] }), { params: { id: CANAL } });
    expect(r.status).toBe(201);
    expect(st.criadas[0]).toMatchObject({ texto: "📎 Resumo.pdf", anexos: [{ id: PDF1, nome: "Resumo.pdf", bytes: 480_000, paginas: 3 }] });
    expect(st.disparos).toEqual([]);
    expect((await r.json()).mensagem.anexos).toEqual([{ id: PDF1, nome: "Resumo.pdf", bytes: 480_000, paginas: 3 }]);
  });
  it("com legenda, a legenda é o texto", async () => {
    await POST(req({ texto: "fiz o resumo", anexos: [PDF1] }), { params: { id: CANAL } });
    expect(st.criadas[0]).toMatchObject({ texto: "fiz o resumo", anexos: [{ id: PDF1 }] });
  });
  it("PDF de outra conversa ou de outra pessoa: 400 e nada é gravado", async () => {
    const r = await POST(req({ texto: "", anexos: [PDF_OUTRO] }), { params: { id: CANAL } });
    expect(r.status).toBe(400);
    expect(st.criadas).toEqual([]);
    st.user = user(B);
    expect((await POST(req({ texto: "", anexos: [PDF1] }), { params: { id: CANAL } })).status).toBe(400);
    expect(st.pedidosAnexo.at(-1)).toEqual({ ids: [PDF1], canalId: CANAL, autorId: B });
  });
  it("no máximo 5 PDFs; ids repetidos e inválidos saem antes de procurar", async () => {
    await POST(req({ texto: "x", anexos: [PDF1, PDF1, "nope", ...Array.from({ length: 8 }, (_, i) => `${i}`.repeat(24))] }), { params: { id: CANAL } });
    expect(st.pedidosAnexo[0].ids).toHaveLength(5);
    expect(st.pedidosAnexo[0].ids[0]).toBe(PDF1);
  });
});
