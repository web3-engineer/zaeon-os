/**
 * P4: com um EXAME aberto no chat do Examiner, a mensagem é a resposta da pergunta da vez — vai pro corretor, não
 * pro harness. Sem exame (ou flag desligada), o caminho normal do P1. Mesmos mocks de route.dmAgente.test.ts.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24), CANAL = "d".repeat(24);
const state: { canal: any; user: any; criadas: any[]; disparos: any[]; publicados: any[]; historico: any[]; atualizacoes: any[] } = { canal: null, user: null, criadas: [], disparos: [], publicados: [], historico: [], atualizacoes: [] };

vi.mock("@/lib/canal/server", () => {
  // sem importActual: o módulo real puxa src/lib/auth → db (exige MONGODB_URI no ambiente de teste)
  return {
    isObjectId: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v),
    prisma: {
      canal: {
        findUnique: async ({ where }: any) => (where.id === state.canal?.id ? state.canal : null),
        update: async ({ data }: any) => { (state as any).atualizacoes.push(data); return state.canal; },
        // #443: a barra de agentes grava com condição (lib/canal/atomico)
        updateMany: async (a: any) => { const { updateManyCanais } = await import("@/lib/canal/fakeCanalDb"); const r = await updateManyCanais(state.canal ? [state.canal] : [], a); if (r.count) (state as any).atualizacoes.push(a.data); return r; },
      },
      canalMensagem: {
        create: async ({ data }: any) => { const r = { id: "m1", createdAt: new Date("2026-09-01T00:00:00Z"), ...data }; state.criadas.push(r); return r; },
        // histórico em ordem DESC (mais recente primeiro), como a rota pede
        findMany: async () => [...state.historico].reverse(),
      },
    },
    sessaoUsuario: async () => state.user,
    exigirFlag: () => null,
    agentesDoCanal: async () => [{ agentKey: "aura", nome: "Aura", avatarUrl: null }, { agentKey: "examiner", nome: "Examiner", avatarUrl: null }],
    // #551: as pessoas da conversa (A = Giulia, B = Martinez)
    pessoas: async (ids: string[]) => new Map(ids.filter((id) => id === A || id === B).map((id) => [id, { id, nome: id === A ? "Giulia" : "Martinez", avatar: null }])),
  };
});
vi.mock("@/lib/canal/realtime", async () => {
  const real = await vi.importActual<typeof import("@/lib/canal/realtime")>("@/lib/canal/realtime");
  return { ...real, publicarPusher: async (c: string, ev: string, p: unknown) => { state.publicados.push([c, ev, p]); } };
});
vi.mock("@/lib/canal/queue", () => ({
  dispararTurnos: async (jobs: any[]) => { state.disparos.push(...jobs); return jobs.map(() => "inline"); },
  depsReais: async () => ({}),
}));

const ex = vi.hoisted(() => ({ aberto: null as any, respostas: [] as any[] }));
vi.mock("@/lib/publicacao/responder", () => ({
  exameAberto: async () => ex.aberto,
  responderExame: async (_db: any, e: any) => { ex.respostas.push(e); return "proxima"; },
}));

import { POST } from "./route";

const req = (texto: unknown) => new Request("http://x/api/canal/x/mensagem", { method: "POST", body: JSON.stringify({ texto }), headers: { "content-type": "application/json" } });
const dmExaminer = () => ({ id: CANAL, ownerId: A, titulo: "Examiner", acesso: "privado", membros: [], agentes: ["examiner"], dmAgente: "examiner" });
const user = (id: string) => ({ id, name: "N", image: null, email: "e@x", role: null });
const liga = (v: string) => { vi.stubEnv("PUBLICAR_VERIFICADO", v); vi.stubEnv("MENSAGENS", "1"); vi.stubEnv("QUEST_PROVA", "1"); };

describe("POST /api/canal/[id]/mensagem · exame do Examiner (P4)", () => {
  beforeEach(() => { state.criadas = []; state.disparos = []; state.publicados = []; state.historico = []; state.atualizacoes = []; state.canal = dmExaminer(); state.user = user(A); ex.aberto = null; ex.respostas = []; });
  afterEach(() => vi.unstubAllEnvs());

  it("exame aberto → a mensagem vai pro corretor, e o harness NÃO roda", async () => {
    liga("1");
    ex.aberto = { id: "e1", status: "em_andamento" };
    const r = await POST(req("minha resposta"), { params: { id: CANAL } });
    expect(r.status).toBe(201);
    expect(ex.respostas).toHaveLength(1);
    expect(ex.respostas[0]).toMatchObject({ texto: "minha resposta" });
    expect(state.disparos).toHaveLength(0);
    expect(state.criadas[0]).toMatchObject({ autorTipo: "humano", texto: "minha resposta" });
    expect((await r.json()).turnos).toEqual([]);
  });
  it("sem exame aberto → o Examiner responde normal (harness)", async () => {
    liga("1");
    await POST(req("oi"), { params: { id: CANAL } });
    expect(ex.respostas).toHaveLength(0);
    expect(state.disparos.map((d) => d.agentKey)).toEqual(["examiner"]);
  });
  it("flag desligada → nunca intercepta", async () => {
    liga("0");
    ex.aberto = { id: "e1", status: "em_andamento" };
    await POST(req("oi"), { params: { id: CANAL } });
    expect(ex.respostas).toHaveLength(0);
    expect(state.disparos).toHaveLength(1);
  });
});
