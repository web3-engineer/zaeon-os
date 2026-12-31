import { describe, expect, it, vi } from "vitest";
import { CYBER_IA, corpoCyber, falarJson } from "./motor";
import { USAGE_VAZIO } from "@/lib/llm/usage";
import * as fs from "node:fs";

const pedido = { system: "s", user: "u", agente: "zaeon", userId: "u1" };
describe("o harness do CYBERESPAÇO (separado do laboratório)", () => {
  it("não importa o harness do laboratório (envelope/personas/ferramentas) — é cópia, não dependência", () => {
    const src = fs.readFileSync(new URL("./motor.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/from "@\/lib\/llm\/envelope"/); expect(src).not.toMatch(/lib\/ai\/personas/); expect(src).not.toMatch(/lib\/scholar/);
    expect(CYBER_IA.maxSaida).toBeLessThanOrEqual(600); expect(CYBER_IA.timeoutMs).toBeLessThanOrEqual(12000);
  });
  it("devolve o JSON (com cercas toleradas) e registra o custo como agente 'cyber:<agente>'", async () => {
    const registrar = vi.fn(async () => true);
    const v = await falarJson<{ a: number }>(pedido, { transporte: async () => ({ texto: "```json\n{\"a\":1}\n```", usage: USAGE_VAZIO }), registrar });
    expect(v).toEqual({ a: 1 });
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ agentKey: "cyber:zaeon", userId: "u1", jsonValido: true, model: CYBER_IA.modelo }));
  });
  it("modelo leve indisponível no projeto → tenta o de reserva na mesma chamada; JSON inválido ou erro → lança (a rota tem a reserva local)", async () => {
    const t = vi.fn(async (_p: unknown, modelo: string) => { if (modelo === CYBER_IA.modelo) throw new Error("Publisher model not found (404)"); return { texto: "{\"ok\":true}", usage: USAGE_VAZIO }; });
    expect(await falarJson(pedido, { transporte: t, registrar: async () => true })).toEqual({ ok: true });
    expect(t).toHaveBeenLastCalledWith(pedido, CYBER_IA.reserva);
    await expect(falarJson(pedido, { transporte: async () => ({ texto: "não é json", usage: USAGE_VAZIO }), registrar: async () => true })).rejects.toThrow(/JSON inválido/);
    await expect(falarJson(pedido, { transporte: async () => { throw new Error("rede"); }, registrar: async () => true })).rejects.toThrow("rede");
  });
  it("os modelos são do Claude (leve, com reserva) — nome de outro provedor numa env antiga é ignorado", () => {
    expect(CYBER_IA.modelo).toMatch(/^(claude-|zaeon-local-)/); expect(CYBER_IA.reserva).toMatch(/^(claude-|zaeon-local-)/);
    const src = fs.readFileSync(new URL("./motor.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/@google-cloud\/vertexai|vertex-credentials|generativelanguage|aiplatform/);
  });
  it("corpo do pedido: o Claude recebe JSON por instrução, teto com folga pro pensamento e esforço baixo — sem temperatura nem response_format", () => {
    const c = corpoCyber(pedido, "claude-haiku") as any;
    expect(c).toMatchObject({ model: "claude-haiku", max_tokens: CYBER_IA.tetoTokens, reasoning_effort: "low" });
    expect(c.temperature).toBeUndefined(); expect(c.response_format).toBeUndefined();
    expect(c.messages[0].content).toMatch(/^s\n\n/); expect(c.messages[0].content.length).toBeGreaterThan(pedido.system.length + 10);
    expect(c.messages[1]).toEqual({ role: "user", content: "u" });
    expect((corpoCyber(pedido, "claude-haiku", { semEsforco: true }) as any).reasoning_effort).toBeUndefined();   // o gateway recusou o campo: reenvia sem
  });
  it("corpo do pedido: o modelo local recebe temperatura, teto curto e response_format — e o system sem a instrução extra", () => {
    const c = corpoCyber({ ...pedido, temperatura: 0.9 }, "zaeon-local-lfm2") as any;
    expect(c).toMatchObject({ model: "zaeon-local-lfm2", temperature: 0.9, max_tokens: CYBER_IA.maxSaida, response_format: { type: "json_object" } });
    expect(c.messages[0].content).toBe("s"); expect(c.reasoning_effort).toBeUndefined();
  });
});
