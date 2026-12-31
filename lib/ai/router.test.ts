/**
 * lib/ai/router.test.ts — a escolha de modelo da IDE de Projetos depois de dez/2026: só o Claude (Sonnet/Opus)
 * e, se o dono forçar, o modelo local de código na frente. Nada de Google, OpenRouter ou "Anthropic travado".
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const gerarMock = vi.hoisted(() => vi.fn());
const gerarLocalMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/llm/envelope", () => ({ gerar: gerarMock }));
vi.mock("@/lib/llm/local", () => ({ gerarLocal: gerarLocalMock }));

import { generate, route } from "./router";

beforeEach(() => { gerarMock.mockReset(); gerarLocalMock.mockReset(); });
afterEach(() => { vi.unstubAllEnvs(); });

describe("route — política pura", () => {
  it("raciocínio profundo (arquitetura, depuração, plano) e refator em autonomia → Opus", () => {
    for (const task of ["architecture", "debug", "plan"] as const) expect(route({ level: "implementation", task })).toMatchObject({ model: "opus", provider: "anthropic", providerModel: "claude-opus" });
    expect(route({ level: "autonomy", task: "refactor" }).model).toBe("opus");
    expect(route({ level: "implementation", task: "refactor" }).model).toBe("sonnet");
  });
  it("volume, edição, diagrama e documento → Sonnet (diagrama/doc iam pro Gemini)", () => {
    for (const task of ["chat", "edit", "scaffold", "filelist", "genfile", "diagram", "doc"] as const) expect(route({ level: "prototype", task })).toMatchObject({ model: "sonnet", providerModel: "claude-sonnet" });
  });
  it("contexto grande não muda mais a escolha (não existe mais 'manda pro Gemini')", () => {
    expect(route({ level: "implementation", task: "edit", contextTokens: 500_000 }).model).toBe("sonnet");
  });
  it("override do usuário vale; 'gemini' de cliente antigo vira Sonnet e a resposta diz que foi convertido", () => {
    expect(route({ level: "prototype", task: "chat", forceModel: "opus" })).toMatchObject({ model: "opus", providerModel: "claude-opus" });
    expect(route({ level: "implementation", task: "debug", forceModel: "sonnet" }).model).toBe("sonnet");
    expect(route({ level: "implementation", task: "debug", forceModel: "gemini" })).toMatchObject({ model: "sonnet", provider: "anthropic", providerModel: "claude-sonnet", fallbackFrom: "gemini" });
  });
  it("nenhuma decisão aponta pra outro provedor", () => {
    for (const level of ["prototype", "implementation", "autonomy"] as const) for (const task of ["chat", "diagram", "doc", "edit", "scaffold", "filelist", "genfile", "architecture", "debug", "refactor", "plan"] as const) {
      const d = route({ level, task, allowAnthropic: false });
      expect(d.provider).toBe("anthropic"); expect(d.providerModel).toMatch(/^claude-/);
    }
  });
});

describe("generate — pelo envelope", () => {
  it("chama o envelope com o grupo do Claude, o dono no ledger e o esforço do degrau", async () => {
    gerarMock.mockResolvedValue({ texto: "feito" });
    const r = await generate({ level: "implementation", task: "edit" }, { system: "s", prompt: "troque x por y", json: true, maxOutputTokens: 2000, userId: "u1" });
    expect(r).toMatchObject({ text: "feito", usedProvider: "anthropic", decision: { model: "sonnet" } });
    expect(gerarMock).toHaveBeenCalledWith(expect.objectContaining({ model: "claude-sonnet", system: "s", user: "troque x por y", json: true, pensar: "low", maxOutputTokens: 2000, ctx: expect.objectContaining({ agentKey: "octa", surface: "projetos", userId: "u1", phase: "ide:edit" }) }));
    await generate({ level: "implementation", task: "debug" }, { prompt: "por que quebra?" });
    expect(gerarMock).toHaveBeenLastCalledWith(expect.objectContaining({ model: "claude-opus", pensar: "high" }));
    expect(gerarLocalMock).not.toHaveBeenCalled();
  });
  it("AI_FORCE_LOCAL=on: o modelo local de código na frente, com o Claude da política de reserva", async () => {
    vi.stubEnv("AI_FORCE_LOCAL", "on");
    gerarLocalMock.mockResolvedValueOnce({ texto: "do coder", local: true, modelo: "zaeon-local-coder" });
    const a = await generate({ level: "implementation", task: "edit" }, { prompt: "p" });
    expect(gerarLocalMock).toHaveBeenCalledWith({ modelo: "codigo", reserva: ["claude-sonnet"] }, expect.objectContaining({ user: "p" }));
    expect(a).toMatchObject({ text: "do coder", usedProvider: "local", decision: { provider: "local", providerModel: "zaeon-local-coder" } });
    gerarLocalMock.mockResolvedValueOnce({ texto: "do claude", local: false, modelo: "claude-sonnet-5-5", fallback: "timeout" });
    const b = await generate({ level: "implementation", task: "edit" }, { prompt: "p" });
    expect(b).toMatchObject({ text: "do claude", usedProvider: "anthropic", decision: { provider: "anthropic", providerModel: "claude-sonnet" } });
    expect(gerarMock).not.toHaveBeenCalled();
  });
});
