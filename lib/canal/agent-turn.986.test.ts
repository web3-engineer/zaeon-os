/**
 * #986 — achado U (o agente respondia duas vezes a figurinha + pergunta mandadas em seguida) e achado X (o "1" de não
 * lida piscava com a conversa aberta). Os mocks do harness são os mesmos da #983 (agent-turn.983.test.ts).
 */
import { describe, it, expect, vi } from "vitest";

const h = vi.hoisted(() => ({
  depsArgs: null as any,
  classificado: { intent: "pesquisa", mode: "research" } as any,
  rota: null as any,
  baseChamada: 0,
}));

vi.mock("@/lib/agent/aura-harness", () => ({
  buildHarnessDeps: (_ctx: any, args: any) => {
    h.depsArgs = args;
    return { classify: async () => h.classificado };
  },
  renderStructuredAnswer: () => "resposta",
}));
vi.mock("@/lib/agent/trajectory", () => ({
  runTrajectory: async (objective: string, ctx: any, deps: any) => { h.rota = await deps.classify(objective, ctx); return {}; },
}));
vi.mock("@/lib/llm/chaves", () => ({ gatewayLigado: () => false }));
vi.mock("@/lib/rag/turno", () => ({ baseParaTurno: async () => { h.baseChamada++; return { trechos: [] }; } }));
vi.mock("@/lib/rag/areas", () => ({ areasDoTurno: () => [] }));
import { executarTurno, superadaPorMaisNova } from "./agent-turn";
import { estaLendoAgora, registrarConversaNaTela } from "@/lib/mensagens/useMensagensResumo";

const U = "a".repeat(24), CANAL = "c".repeat(24);
const m = (id: string, autorTipo: string, autorId: string, mencoes: string[] = [], min = 0) =>
  ({ id, canalId: CANAL, autorTipo, autorId, texto: id, mencoes, createdAt: new Date(Date.now() - (10 - min) * 60_000) });

describe("#986 (achado U): a vez do agente que foi superada por uma mensagem mais nova é pulada", () => {
  it("conversa só com o agente: figurinha e logo depois uma pergunta → a vez da figurinha é pulada", () => {
    const msgs = [m("fig", "humano", U, [], 1), m("perg", "humano", U, [], 2)];
    expect(superadaPorMaisNova(msgs, "fig", "aura", true)).toBe(true);
    expect(superadaPorMaisNova(msgs, "perg", "aura", true)).toBe(false);
  });

  it("o agente já respondeu depois → não pula (a mais nova é outra rodada)", () => {
    const msgs = [m("fig", "humano", U, [], 1), m("resp", "agente", "aura", [], 2), m("perg", "humano", U, [], 3)];
    expect(superadaPorMaisNova(msgs, "fig", "aura", true)).toBe(false);
  });

  it("grupo: só pula se a mais nova menciona este agente; mensagem de outra pessoa não conta", () => {
    const outra = "b".repeat(24);
    expect(superadaPorMaisNova([m("fig", "humano", U), m("x", "humano", U, [], 1)], "fig", "zaeon", false)).toBe(false);
    expect(superadaPorMaisNova([m("fig", "humano", U), m("x", "humano", U, ["zaeon"], 1)], "fig", "zaeon", false)).toBe(true);
    expect(superadaPorMaisNova([m("fig", "humano", U), m("x", "humano", outra, ["zaeon"], 1)], "fig", "zaeon", false)).toBe(false);
  });

  it("sem a mensagem que chamou (ou sem id) → não pula", () => {
    expect(superadaPorMaisNova([m("perg", "humano", U)], "sumiu", "aura", true)).toBe(false);
    expect(superadaPorMaisNova([m("perg", "humano", U)], null, "aura", true)).toBe(false);
  });

  it("executarTurno: a vez superada para antes de gerar (não responde duas vezes)", async () => {
    const gerar = vi.fn();
    const desc = [m("perg", "humano", U, [], 2), m("fig", "humano", U, [], 1)];
    const prisma: any = {
      canal: { findUnique: async () => ({ id: CANAL, ownerId: U, membros: [], agentes: ["aura"], dmAgente: "aura", dmCom: null }) },
      mentorTemplate: { findMany: async () => [] },
      agentProfile: { findMany: async () => [] },
      canalMensagem: { findMany: async () => desc, create: vi.fn() },
      user: { findMany: async () => [] },
    };
    const r = await executarTurno({ canalId: CANAL, agentKey: "aura", userId: U, mensagemId: "fig" } as any, { prisma, gerar, publicar: vi.fn() } as any);
    expect(r).toEqual({ ok: false, motivo: "superada" });
    expect(gerar).not.toHaveBeenCalled();
  });
});

describe("#986 (achado X): a conversa que está na tela não acende o '1' do selo", () => {
  it("registra a conversa aberta; só conta como lendo se ela diz que está lendo", () => {
    let lendo = true;
    const tirar = registrarConversaNaTela("c1", () => lendo);
    expect(estaLendoAgora("c1")).toBe(true);
    expect(estaLendoAgora("c2")).toBe(false);
    expect(estaLendoAgora(undefined)).toBe(false);
    lendo = false;
    expect(estaLendoAgora("c1")).toBe(false);
    tirar();
    lendo = true;
    expect(estaLendoAgora("c1")).toBe(false);
  });

  it("uma conversa nova registrada não é apagada quando a antiga sai depois", () => {
    const tirarA = registrarConversaNaTela("a", () => true);
    const tirarB = registrarConversaNaTela("b", () => true);
    tirarA();
    expect(estaLendoAgora("b")).toBe(true);
    tirarB();
  });
});
