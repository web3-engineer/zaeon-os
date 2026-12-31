import { describe, it, expect, vi } from "vitest";
import { gerarTextoPublico, poolPublicoLigado } from "./publico";

const ENV = { GATEWAY_URL: "http://litellm:4000", GATEWAY_KEY_AURA: "sk-aura" };
const resposta = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const ok = (content: string, model: string, id: string) => resposta(200, { model, choices: [{ message: { content } }] }, { "x-litellm-model-id": id });
const o = { system: "s", prompt: "Título: X\nAbstract: Y", surface: "pesquisa" as const, phase: "resumo-artigo" };
const modeloDe = (chamada: unknown[]) => JSON.parse((chamada[1] as RequestInit).body as string).model;

describe("gerarTextoPublico — texto de conteúdo público (a pessoa está esperando)", () => {
  it("padrão: direto no Claude rápido, com a key do agente aura", async () => {
    const f = vi.fn(async (_u: unknown, _i?: RequestInit) => ok("resumo", "claude-haiku-5-5", "anthropic-haiku"));
    const r = await gerarTextoPublico(o, { env: ENV, fetchImpl: f as any, registrar: async () => true });
    expect(r).toEqual({ texto: "resumo", alvo: "anthropic" });
    expect(f).toHaveBeenCalledTimes(1);
    expect(modeloDe(f.mock.calls[0])).toBe("claude-haiku");
    expect((f.mock.calls[0][1]!.headers as Record<string, string>).Authorization).toBe("Bearer sk-aura");
    expect(poolPublicoLigado(ENV)).toBe(false);
    expect(poolPublicoLigado({ ...ENV, POOL_PUBLICO: "1" })).toBe(false);   // o "ligado" antigo não liga o local
  });
  it("POOL_PUBLICO=local: tenta o modelo local (zaeon-pool-lite) e ele responde", async () => {
    const f = vi.fn(async (_u: unknown, _i?: RequestInit) => ok("resumo local", "lfm2-8b", "contabo-pool-lfm2"));
    const r = await gerarTextoPublico(o, { env: { ...ENV, POOL_PUBLICO: "local" }, fetchImpl: f as any, registrar: async () => true });
    expect(r).toEqual({ texto: "resumo local", alvo: "contabo" });
    expect(modeloDe(f.mock.calls[0])).toBe("zaeon-pool-lite");
  });
  it("POOL_PUBLICO=local e o local fora/vazio → o Claude rápido responde (o aluno nunca fica sem resumo)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const primeira of [() => resposta(503, { error: { message: "contabo fora" } }), () => ok("  ", "lfm2-8b", "contabo-pool-lfm2")]) {
      const f = vi.fn(async (_u: unknown, i?: RequestInit) => (JSON.parse(i!.body as string).model === "zaeon-pool-lite" ? primeira() : ok("resumo", "claude-haiku-5-5", "anthropic-haiku")));
      const r = await gerarTextoPublico(o, { env: { ...ENV, POOL_PUBLICO: "local" }, fetchImpl: f as any, registrar: async () => true });
      expect(r).toEqual({ texto: "resumo", alvo: "anthropic" });
      expect(f.mock.calls.map(modeloDe)).toEqual(["zaeon-pool-lite", "claude-haiku"]);
    }
  });
  it("sem gateway não há outro provedor atrás: erro, zero fetch", async () => {
    const f = vi.fn();
    await expect(gerarTextoPublico(o, { env: { POOL_PUBLICO: "local" }, fetchImpl: f as any, registrar: async () => true })).rejects.toThrow(/provedor_fora/);
    expect(f).not.toHaveBeenCalled();
  });
});
