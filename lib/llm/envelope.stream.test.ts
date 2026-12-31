/**
 * gerarJsonStreamRes — a PRÉVIA do rascunho do chat, agora pelo stream (SSE) do gateway com o Claude.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { gerarJsonStreamRes, ErroLlm, _zerarEsforcoRecusado } from "./envelope";

const ctx = { agentKey: "aura", surface: "estudos" as const };
const ENV = { GATEWAY_URL: "http://litellm:4000", GATEWAY_KEY_AURA: "sk-aura" };
const registrar = () => vi.fn().mockResolvedValue(true);

/** uma resposta SSE do gateway: cada item é um evento `data:` (objeto → JSON) */
function sse(eventos: unknown[], o: { status?: number; id?: string; pausaMs?: number } = {}): Response {
  const enc = new TextEncoder();
  const corpo = new ReadableStream<Uint8Array>({
    async start(c) {
      for (const e of eventos) {
        if (o.pausaMs) await new Promise((r) => setTimeout(r, o.pausaMs));
        c.enqueue(enc.encode(`data: ${typeof e === "string" ? e : JSON.stringify(e)}\n\n`));
      }
      c.close();
    },
  });
  return new Response(corpo, { status: o.status ?? 200, headers: { "content-type": "text/event-stream", "x-litellm-model-id": o.id ?? "anthropic-sonnet-chat" } });
}
const pedaco = (content: string) => ({ model: "claude-sonnet-5-5", choices: [{ delta: { content } }] });
const fim = { model: "claude-sonnet-5-5", choices: [{ delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 30, completion_tokens: 9, total_tokens: 39 } };
const json = (content: string) => new Response(JSON.stringify({ model: "claude-sonnet-5-5", choices: [{ message: { content }, finish_reason: "stop" }] }), { status: 200, headers: { "x-litellm-model-id": "anthropic-sonnet-chat" } });
const corpoDe = (init?: RequestInit) => JSON.parse(String(init?.body ?? "{}"));

beforeEach(() => { _zerarEsforcoRecusado(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

describe("gerarJsonStreamRes (a prévia do rascunho)", () => {
  it("entrega o JSON acumulado a cada pedaço de TEXTO e devolve o valor parseado, com usage e quem serviu", async () => {
    const vistos: string[] = [];
    const f = vi.fn(async (_u: unknown, _i?: RequestInit) => sse([{ choices: [{ delta: { reasoning_content: "pensando…" } }] }, pedaco('{"nucleo":"A mi'), pedaco('tose"}'), fim, "[DONE]"]));
    const { valor, res } = await gerarJsonStreamRes<{ nucleo: string }>({ system: "s", user: "u", ctx }, (acc) => vistos.push(acc), { env: ENV, fetchImpl: f as any, registrar: registrar() });
    expect(vistos).toEqual(['{"nucleo":"A mi', '{"nucleo":"A mitose"}']);   // o pensamento não vira prévia
    expect(valor.nucleo).toBe("A mitose");
    expect(res).toMatchObject({ provedor: "litellm", alvo: "anthropic", modelo: "claude-sonnet-5-5", finishReason: "stop" });
    expect(res.usage.totalTokens).toBe(39);
    expect(corpoDe(f.mock.calls[0][1])).toMatchObject({ model: "claude-sonnet", stream: true, stream_options: { include_usage: true } });
  });
  it("o stream falhou (gateway 503): a chamada SEM stream responde", async () => {
    const f = vi.fn(async (_u: unknown, i?: RequestInit) => (corpoDe(i).stream ? new Response(JSON.stringify({ error: { message: "upstream" } }), { status: 503 }) : json('{"nucleo":"pela chamada normal"}')));
    const { valor } = await gerarJsonStreamRes<{ nucleo: string }>({ system: "s", user: "u", ctx }, () => {}, { env: ENV, fetchImpl: f as any, registrar: registrar() });
    expect(valor.nucleo).toBe("pela chamada normal");
    expect(f.mock.calls.map((c) => Boolean(corpoDe(c[1]).stream))).toEqual([true, false]);
  });
  it("o stream voltou vazio: a chamada sem stream tenta", async () => {
    const f = vi.fn(async (_u: unknown, i?: RequestInit) => (corpoDe(i).stream ? sse([fim, "[DONE]"]) : json('{"nucleo":"ok"}')));
    const { valor } = await gerarJsonStreamRes<{ nucleo: string }>({ system: "s", user: "u", ctx }, () => {}, { env: ENV, fetchImpl: f as any, registrar: registrar() });
    expect(valor.nucleo).toBe("ok"); expect(f).toHaveBeenCalledTimes(2);
  });
  it("erro que repetir NÃO resolve (teto de orçamento, auth) sobe direto — sem segunda chamada", async () => {
    for (const [status, msg, classe] of [[400, "Budget has been exceeded", "teto"], [401, "invalid api key", "auth"]] as const) {
      const f = vi.fn(async () => new Response(JSON.stringify({ error: { message: msg } }), { status }));
      const e = await gerarJsonStreamRes({ system: "s", user: "u", ctx }, () => {}, { env: ENV, fetchImpl: f as any, registrar: registrar() }).catch((x) => x);
      expect(e).toBeInstanceOf(ErroLlm); expect(e.classe).toBe(classe); expect(f).toHaveBeenCalledTimes(1);
    }
  });
  it("erro NO MEIO do stream (evento error) → a chamada sem stream assume", async () => {
    const f = vi.fn(async (_u: unknown, i?: RequestInit) => (corpoDe(i).stream ? sse([pedaco('{"nuc'), { error: { message: "overloaded", code: 529 } }]) : json('{"nucleo":"recuperado"}')));
    const { valor } = await gerarJsonStreamRes<{ nucleo: string }>({ system: "s", user: "u", ctx }, () => {}, { env: ENV, fetchImpl: f as any, registrar: registrar() });
    expect(valor.nucleo).toBe("recuperado");
  });
  it("modelo local e pool não usam stream: seguem pela chamada normal", async () => {
    for (const model of ["zaeon-local-lfm2", "zaeon-pool-lite"]) {
      const f = vi.fn(async (_u: unknown, _i?: RequestInit) => json('{"a":1}'));
      const { valor } = await gerarJsonStreamRes<{ a: number }>({ system: "s", user: "u", ctx, model }, () => {}, { env: { ...ENV, GATEWAY_MASTER_KEY: "m" }, fetchImpl: f as any, registrar: registrar() });
      expect(valor.a).toBe(1);
      expect(corpoDe(f.mock.calls[0][1]).stream).toBeUndefined();
    }
  });
  it("o ledger grava as duas tentativas quando o stream cai (falha + sucesso)", async () => {
    const reg = registrar();
    const f = vi.fn(async (_u: unknown, i?: RequestInit) => (corpoDe(i).stream ? new Response("{}", { status: 502 }) : json('{"nucleo":"ok"}')));
    await gerarJsonStreamRes({ system: "s", user: "u", ctx }, () => {}, { env: ENV, fetchImpl: f as any, registrar: reg });
    await new Promise((r) => setTimeout(r, 0));
    expect(reg.mock.calls.map((c) => (c[0] as any).ok)).toEqual([false, true]);
  });
});
