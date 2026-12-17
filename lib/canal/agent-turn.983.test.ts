/**
 * #983 PR 2 (achado M): uma mensagem que é SÓ figurinha é uma reação — o turno do agente não busca na base,
 * roteia como "conversa" (modo rápido, que nunca chega na coleta/web) e leva a instrução de responder curto.
 * No teste em produção, "[figurinha da Zaeon: brava]" foi pesquisado e um vídeo sem relação entrou na resposta.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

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
vi.mock("@/lib/ai/personas", () => ({ PERSONAS: {}, buildPersona: () => "" }));
vi.mock("@/lib/rag/turno", () => ({ baseParaTurno: async () => { h.baseChamada++; return { trechos: [] }; } }));
vi.mock("@/lib/rag/areas", () => ({ areasDoTurno: () => [] }));

import { gerarComHarness, INSTRUCAO_FIGURINHA } from "./agent-turn";
import { soFigurinhaParaIA } from "@/lib/mensagens/emojisAgentes";

const agente = { tipo: "roster", agentKey: "aura", nome: "Aura", bio: "" } as any;
const gerar = (objective: string) => gerarComHarness({ agente, objective, history: [], canal: { id: "c" } as any, userId: "u" } as any);

beforeEach(() => { h.depsArgs = null; h.rota = null; h.baseChamada = 0; });

describe("#983 PR 2 · achado M — figurinha não vira pesquisa", () => {
  it("reconhece quando o que a IA recebeu é só figurinha", () => {
    expect(soFigurinhaParaIA("[figurinha da Zaeon: brava]")).toBe(true);
    expect(soFigurinhaParaIA(" [figurinha do Caio: pensando] [figurinha da Aura: adorei] ")).toBe(true);
    expect(soFigurinhaParaIA("[figurinha da Aura: adorei] me explica fotossíntese")).toBe(false);
    expect(soFigurinhaParaIA("o que é uma figurinha?")).toBe(false);
  });

  it("só figurinha: sem base, roteada como conversa rápida e com a instrução de responder curto", async () => {
    await gerar("[figurinha da Zaeon: brava]");
    expect(h.baseChamada).toBe(0);
    expect(h.depsArgs.baseConhecimento).toBeNull();
    expect(h.depsArgs.systemContext.startsWith(INSTRUCAO_FIGURINHA)).toBe(true);
    expect(h.rota).toMatchObject({ intent: "conversa", mode: "quick" });
  });

  it("figurinha com pergunta continua igual: busca na base e segue o roteamento normal", async () => {
    await gerar("[figurinha da Aura: pensando] o que é fotossíntese?");
    expect(h.baseChamada).toBe(1);
    expect(h.depsArgs.systemContext).not.toContain(INSTRUCAO_FIGURINHA);
    expect(h.rota).toMatchObject({ intent: "pesquisa", mode: "research" });
  });
});
