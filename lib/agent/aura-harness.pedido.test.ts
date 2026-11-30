/** P2: o cartão do pedido de estudo entra no fim do nucleo pelo CÓDIGO (como a lista de livros), não pelo modelo. */
import { describe, it, expect, vi, afterEach } from "vitest";
import { buildHarnessDeps } from "./aura-harness";
import type { ToolContext } from "./runtime";
import { runTrajectoryTraced } from "./trajectory";
import { classifyHeuristic } from "./router";
import { pedeEstudo, temaDoPedido } from "@/lib/pedidos/pedidos";

afterEach(() => vi.unstubAllEnvs());

const ctx: ToolContext = { activeTab: "escritorio", plan: "free", execMode: "auto", canalId: "d".repeat(24) };
const CARTAO = { slug: "solana-basico", titulo: "Solana básico", descricao: "", nicho: "", status: "aberto", apoios: 1, autor: "Ana", quest: null };

describe("harness × pedir_estudo", () => {
  it("o pedido registrado pela ferramenta sai como bloco pedido-estudo no fim da resposta", async () => {
    const runToolImpl = vi.fn(async (name: string) => (name === "pedir_estudo"
      ? { ok: true, findings: [{ claim: "Pedido registrado: «Solana básico».", confidence: "alta" }], pedido: CARTAO, provenance: {} }
      : { ok: true, findings: [], provenance: {} }));
    const genJson = vi.fn(async (system: string): Promise<any> => (/reasoning/i.test(system) ? { reasoning: "R" } : { nucleo: "Anotei seu pedido." }));
    const d = buildHarnessDeps(ctx, { genJson, runToolImpl: runToolImpl as any, retryDelayMs: 0 });
    d.classify = async () => ({ intent: "conversa", mode: "quick", academicMode: "flexible" }) as any;
    await d.runTool("pedir_estudo", { titulo: "Solana básico" }, ctx);
    const { answer } = await runTrajectoryTraced("quero um estudo de solana", ctx, d);
    expect(answer.nucleo).toMatch(/^Anotei seu pedido\./);
    expect(answer.nucleo.endsWith("```pedido-estudo\n" + JSON.stringify(CARTAO) + "\n```")).toBe(true);
  });
});

describe("roteamento: pedir um estudo vai PELO CÓDIGO até a ferramenta (não depende do modelo escolher)", () => {
  it("pedeEstudo / temaDoPedido", () => {
    expect(pedeEstudo("Quero pedir um estudo sobre Solana do zero")).toBe(true);
    expect(pedeEstudo("faz um pedido de estudo de zk proofs")).toBe(true);
    expect(pedeEstudo("o que é um estudo de caso?")).toBe(false);
    expect(temaDoPedido("Quero pedir um estudo sobre Solana do zero.")).toEqual({ titulo: "Solana do zero", descricao: "Quero pedir um estudo sobre Solana do zero." });
    expect(temaDoPedido("faz um pedido de estudo").titulo).toBe("");
  });
  it("com a flag ligada, a heurística manda pra intenção pedir_estudo; desligada, não", () => {
    vi.stubEnv("PEDIDOS_ESTUDO", "1");
    expect(classifyHeuristic("quero pedir um estudo sobre Solana", {}).intent).toBe("pedir_estudo");
    vi.stubEnv("PEDIDOS_ESTUDO", "0");
    expect(classifyHeuristic("quero pedir um estudo sobre Solana", {}).intent).not.toBe("pedir_estudo");
  });
  it("ponta a ponta: classify → plan → runTool(pedir_estudo, {titulo}) → cartão no fim", async () => {
    vi.stubEnv("PEDIDOS_ESTUDO", "1");
    const runToolImpl = vi.fn(async (name: string) => (name === "pedir_estudo"
      ? { ok: true, findings: [{ claim: "Pedido registrado: «Solana do zero».", confidence: "alta" }], pedido: { ...CARTAO, titulo: "Solana do zero" }, provenance: {} }
      : { ok: true, findings: [], provenance: {} }));
    const genJson = vi.fn(async (system: string): Promise<any> => (/reasoning/i.test(system) ? { reasoning: "R" } : { nucleo: "Pronto, registrei." }));
    const d = buildHarnessDeps(ctx, { genJson, runToolImpl: runToolImpl as any, retryDelayMs: 0 });
    d.classify = async (o: string) => classifyHeuristic(o, {}) as any;
    const { answer } = await runTrajectoryTraced("Quero pedir um estudo sobre Solana do zero", ctx, d);
    expect(runToolImpl).toHaveBeenCalledWith("pedir_estudo", { titulo: "Solana do zero", descricao: "Quero pedir um estudo sobre Solana do zero" }, expect.anything(), expect.anything());
    expect(answer.nucleo).toContain("```pedido-estudo");
    const sys = (genJson.mock.calls as any[]).map((c) => String(c[0])).find((x) => x.includes("PEDIDO DE ESTUDO"));
    expect(sys).toMatch(/não escreva o cartão/);
  });
  it("a ferramenta recusou (limite) → o rascunho recebe o motivo pra dizer à pessoa, e não sai cartão", async () => {
    vi.stubEnv("PEDIDOS_ESTUDO", "1");
    const runToolImpl = vi.fn(async (name: string) => (name === "pedir_estudo"
      ? { ok: false, code: "rate_limited", error: "Você já fez 5 pedidos hoje. Amanhã dá pra pedir mais.", provenance: {} }
      : { ok: true, findings: [], provenance: {} }));
    const genJson = vi.fn(async (system: string): Promise<any> => (/reasoning/i.test(system) ? { reasoning: "R" } : { nucleo: "Não deu." }));
    const d = buildHarnessDeps(ctx, { genJson, runToolImpl: runToolImpl as any, retryDelayMs: 0 });
    d.classify = async (o: string) => classifyHeuristic(o, {}) as any;
    const { answer } = await runTrajectoryTraced("quero pedir um estudo sobre Solana", ctx, d);
    expect(answer.nucleo).not.toContain("```pedido-estudo");
    const sys = (genJson.mock.calls as any[]).map((c) => String(c[0])).find((x) => x.includes("PEDIDO DE ESTUDO"));
    expect(sys).toContain("Você já fez 5 pedidos hoje");
  });
});

describe("flag desligada: nenhum caminho do roteador cai em pedir_estudo", () => {
  it("o voto do kNN/modelo em pedir_estudo vira conversa quando a ferramenta não existe", async () => {
    vi.stubEnv("PEDIDOS_ESTUDO", "0");
    vi.stubEnv("ROTEADOR_KNN", "off");
    const { classify } = await import("./router");
    vi.doMock("@/lib/scholar/gemini", () => ({ geminiJson: async () => ({ intent: "pedir_estudo", kind: null }) }));
    const r = await classify("me ajuda com isso aqui por favor agora", {});
    expect(r.intent).toBe("conversa");
    vi.doUnmock("@/lib/scholar/gemini");
  });
});

describe("revisão #889 · onde e quando a ferramenta roda", () => {
  const sem = (ctxTurno: ToolContext, gen?: any) => {
    const runToolImpl = vi.fn(async () => ({ ok: true, findings: [], provenance: {} }));
    const genJson = gen ?? vi.fn(async (system: string): Promise<any> => (/reasoning/i.test(system) ? { reasoning: "R" } : { nucleo: "Sobre o que você quer o estudo?" }));
    const d = buildHarnessDeps(ctxTurno, { genJson, runToolImpl: runToolImpl as any, retryDelayMs: 0 });
    d.classify = async (o: string) => classifyHeuristic(o, {}) as any;
    return { d, runToolImpl, genJson };
  };
  it("pedido VAGO ('faz um pedido de estudo') → não grava nada; o rascunho pergunta o tema", async () => {
    vi.stubEnv("PEDIDOS_ESTUDO", "1");
    const { d, runToolImpl, genJson } = sem(ctx);
    await runTrajectoryTraced("faz um pedido de estudo", ctx, d);
    expect(runToolImpl).not.toHaveBeenCalledWith("pedir_estudo", expect.anything(), expect.anything(), expect.anything());
    const sys = (genJson.mock.calls as any[]).map((c) => String(c[0])).find((x) => x.includes("PEDIDO DE ESTUDO"));
    expect(sys).toMatch(/pergunte o que ela quer estudar/);
  });
  it("fora de um canal (chat principal, outras telas) → nem roteia pra pedir_estudo nem chama a ferramenta", async () => {
    vi.stubEnv("PEDIDOS_ESTUDO", "1");
    const fora: ToolContext = { activeTab: "estudos", plan: "free", execMode: "auto" };
    const { d, runToolImpl } = sem(fora);
    d.classify = buildHarnessDeps(fora, { genJson: vi.fn() as any, runToolImpl: runToolImpl as any }).classify;
    const r = await d.classify("quero pedir um estudo sobre Solana", fora);
    expect(r.intent).not.toBe("pedir_estudo");
  });
});
