/** P2: o cartão do pedido de estudo entra no fim do nucleo pelo CÓDIGO (como a lista de livros), não pelo modelo. */
import { describe, it, expect, vi } from "vitest";
import { buildHarnessDeps } from "./aura-harness";
import type { ToolContext } from "./runtime";
import { runTrajectoryTraced } from "./trajectory";

const ctx: ToolContext = { activeTab: "escritorio", plan: "free", execMode: "auto" };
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
