/**
 * Mensagens (P1): na conversa 1:1 com um agente (Canal.dmAgente) quem responde é SEMPRE esse agente — sem "tchau"
 * que o tire, sem @ que traga outro, e no primeiro oi (não a Aura padrão). Mesmos mocks de route.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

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

import { POST } from "./route";

const req = (texto: unknown) => new Request("http://x/api/canal/x/mensagem", { method: "POST", body: JSON.stringify({ texto }), headers: { "content-type": "application/json" } });
const dmExaminer = () => ({ id: CANAL, ownerId: A, titulo: "Examiner", acesso: "privado", membros: [], agentes: ["examiner"], dmAgente: "examiner" });
const user = (id: string) => ({ id, name: "N", image: null, email: "e@x", role: null });

describe("POST /api/canal/[id]/mensagem · conversa 1:1 com agente", () => {
  beforeEach(() => { state.criadas = []; state.disparos = []; state.publicados = []; state.historico = []; state.atualizacoes = []; state.canal = dmExaminer(); state.user = user(A); });

  it("primeiro oi (sem histórico) → responde o agente da conversa, não a Aura", async () => {
    const r = await POST(req("oi"), { params: { id: CANAL } });
    expect(r.status).toBe(201);
    expect(state.disparos.map((d) => d.agentKey)).toEqual(["examiner"]);
  });

  it("\"tchau examiner\" não tira o agente: ele responde e não entra a linha \"saiu da conversa\"", async () => {
    state.historico = [{ autorTipo: "humano", autorId: A, texto: "oi" }, { autorTipo: "agente", autorId: "examiner", texto: "olá" }];
    const r = await POST(req("tchau examiner, pode ir"), { params: { id: CANAL } });
    expect(r.status).toBe(201);
    expect(state.disparos.map((d) => d.agentKey)).toEqual(["examiner"]);
    expect(state.criadas.filter((m) => m.autorTipo === "sistema")).toHaveLength(0);
    expect((await r.json()).dispensadas).toBeUndefined();
  });

  it("@aura numa conversa com o Examiner não traz a Aura: só o Examiner responde e a barra não muda", async () => {
    const r = await POST(req("@aura me ajuda"), { params: { id: CANAL } });
    expect(r.status).toBe(201);
    expect(state.disparos.map((d) => d.agentKey)).toEqual(["examiner"]);
    expect(state.canal.agentes).toEqual(["examiner"]);
  });
});
