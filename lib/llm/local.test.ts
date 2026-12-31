import { describe, it, expect, vi, beforeEach } from "vitest";
import { gerarLocal, gerarLocalJson, localLigado, grupoDe, GRUPOS, _emVoo } from "./local";
import type { Deps } from "./envelope";

const ctx = { agentKey: "aura", surface: "estudos" as const };
const ENV = { GATEWAY_URL: "http://litellm:4000", GATEWAY_KEY_LOCAL: "sk-local", GATEWAY_KEY_AURA: "sk-aura" };
const resposta = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const okLocal = (content: string) =>
  resposta(200, { model: "qwen3-coder", choices: [{ message: { content }, finish_reason: "stop" }], usage: { prompt_tokens: 50, completion_tokens: 5, total_tokens: 55 } }, { "x-litellm-model-id": "contabo-coder" });

const okClaude = (content = '{"via":"claude"}') => resposta(200, { model: "claude-sonnet-5-5", choices: [{ message: { content }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }, { "x-litellm-model-id": "anthropic-sonnet-chat" });
const corpoDe = (init: RequestInit | undefined) => JSON.parse(String(init?.body ?? "{}"));
/** a rede de mentira: o modelo LOCAL responde o que o teste mandar; o Claude (a reserva) responde `claude` (padrão: ok) */
function rede(local: () => Response | Promise<Response>, claude: () => Response | Promise<Response> = () => okClaude()) {
  return vi.fn(async (_url: unknown, init?: RequestInit) => (String(corpoDe(init).model).startsWith("zaeon-local-") ? local() : claude()));
}
const modelos = (f: ReturnType<typeof rede>) => f.mock.calls.map((c) => corpoDe(c[1]).model);

function deps(over: Partial<Deps> = {}): Deps & { linhas: any[] } {
  const linhas: any[] = [];
  return { registrar: async (l: any) => { linhas.push(l); return true; }, env: ENV, ...over, linhas } as any;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => { _emVoo["zaeon-local-lfm2"] = 0; _emVoo["zaeon-local-coder"] = 0; vi.spyOn(console, "warn").mockImplementation(() => {}); });

describe("localLigado / grupoDe", () => {
  it("ligado por default com gateway + key; LOCAL_DIRETO '0'/'off' desliga o gate inteiro", () => {
    expect(localLigado(ENV)).toBe(true);
    expect(localLigado({ ...ENV, LOCAL_DIRETO: "0" })).toBe(false);
    expect(localLigado({ ...ENV, LOCAL_DIRETO: "off" })).toBe(false);
  });
  it("sem GATEWAY_URL ou sem key que enxergue zaeon-local-* → desligado", () => {
    expect(localLigado({ GATEWAY_KEY_LOCAL: "k" })).toBe(false);
    expect(localLigado({ GATEWAY_URL: "http://g", GATEWAY_KEY_AURA: "k" })).toBe(false);
  });
  it("grupoDe mapeia os modelos e respeita o override de env", () => {
    expect(grupoDe("texto", ENV)).toBe("zaeon-local-lfm2");
    expect(grupoDe("codigo", ENV)).toBe("zaeon-local-coder");
    expect(grupoDe("codigo", { ...ENV, LOCAL_CODIGO_MODELO: "zaeon-local-outro" })).toBe("zaeon-local-outro");
    expect(GRUPOS.texto.grupo).toBe("zaeon-local-lfm2");
  });
});

describe("gerarLocal — local-first", () => {
  it('codigo → zaeon-local-coder no gateway, key local; ledger alvo contabo', async () => {
    const f = rede(() => okLocal("function soma(a,b){return a+b}"));
    const d = deps({ fetchImpl: f as any });
    const r = await gerarLocal({ modelo: "codigo", reserva: ["claude-opus"] }, { system: "s", user: "escreve soma", ctx }, d);
    expect(r.local).toBe(true); expect(r.alvo).toBe("contabo"); expect(r.fallback).toBeUndefined();
    const [url, init] = (f.mock.calls[0] as any);
    expect(url).toBe("http://litellm:4000/v1/chat/completions");
    expect(init.headers.Authorization).toBe("Bearer sk-local");
    expect(modelos(f)).toEqual(["zaeon-local-coder"]);   // a reserva nem é chamada
    await tick();
    expect(d.linhas).toHaveLength(1); expect(d.linhas[0]).toMatchObject({ alvo: "contabo", ok: true });
  });
  it('modelo "texto" bate no zaeon-local-lfm2 (a outra porta do gate)', async () => {
    const f = rede(() => okLocal("resposta curta"));
    const r = await gerarLocal({ modelo: "texto", reserva: ["claude-haiku"] }, { user: "u", ctx }, deps({ fetchImpl: f as any }));
    expect(r.local).toBe(true);
    expect(modelos(f)).toEqual(["zaeon-local-lfm2"]);
  });
});

describe("gerarLocal — a reserva é o Claude", () => {
  it("Contabo 500 → Claude na mesma chamada; ledger contabo ok:false + anthropic ok:true", async () => {
    const f = rede(() => resposta(500, { error: { message: "ollama down" } }));
    const d = deps({ fetchImpl: f as any });
    const r = await gerarLocal({ modelo: "texto", reserva: ["claude-sonnet"] }, { user: "u", ctx }, d);
    expect(r.local).toBe(false); expect(r.fallback).toBe("erro"); expect(r.alvo).toBe("anthropic"); expect(r.texto).toBe('{"via":"claude"}');
    expect(modelos(f)).toEqual(["zaeon-local-lfm2", "claude-sonnet"]);
    await tick();
    expect(d.linhas.map((l) => [l.alvo, l.ok])).toEqual([["contabo", false], ["anthropic", true]]);
  });
  it("resposta vazia (só pensamento) → Claude", async () => {
    const f = rede(() => okLocal("<think>pensando…</think>"));
    const r = await gerarLocal({ modelo: "texto", reserva: ["claude-haiku"] }, { user: "u", ctx }, deps({ fetchImpl: f as any }));
    expect(r.fallback).toBe("vazio"); expect(r.local).toBe(false);
  });
  it("systemReserva: o local vai só com o user; o Claude recebe o system", async () => {
    const f = rede(() => resposta(500, { error: { message: "x" } }), () => okClaude("safe"));
    const r = await gerarLocal({ modelo: "texto", reserva: ["claude-haiku"], systemReserva: "SYS" }, { user: "oi", ctx }, deps({ fetchImpl: f as any }));
    expect(r.texto).toBe("safe");
    expect(corpoDe(f.mock.calls[0][1]).messages[0].role).toBe("user");
    expect(corpoDe(f.mock.calls[1][1]).messages[0]).toEqual({ role: "system", content: "SYS" });
  });
  it("gate PURO (reserva:[]) → o local falhou e o erro sobe, SEM tocar no Claude", async () => {
    const f = rede(() => resposta(500, { error: { message: "x" } }));
    await expect(gerarLocal({ modelo: "codigo", reserva: [] }, { user: "u", ctx }, deps({ fetchImpl: f as any }))).rejects.toThrow(/indispon[ií]vel \(erro\).*sem reserva/);
    expect(modelos(f)).toEqual(["zaeon-local-coder"]);
  });
  it("flag LOCAL_DIRETO=0 → Claude direto, ZERO chamada à Contabo", async () => {
    const f = rede(() => okLocal("não devia"));
    const r = await gerarLocal({ modelo: "texto", reserva: ["claude-haiku"] }, { user: "u", ctx }, deps({ fetchImpl: f as any, env: { ...ENV, LOCAL_DIRETO: "0" } }));
    expect(modelos(f)).toEqual(["claude-haiku"]); expect(r.fallback).toBe("desligado"); expect(r.local).toBe(false);
  });
  it("teto em voo por GRUPO: grupo ocupado vai direto pro Claude (não enfileira na CPU)", async () => {
    _emVoo["zaeon-local-coder"] = 1;
    const f = rede(() => okLocal("não devia"));
    const r = await gerarLocal({ modelo: "codigo", reserva: ["claude-sonnet"], maxEmVoo: 1 }, { user: "u", ctx }, deps({ fetchImpl: f as any }));
    expect(modelos(f)).toEqual(["claude-sonnet"]); expect(r.fallback).toBe("ocupado");
    // o grupo "texto" segue livre — tetos independentes por grupo real
    const g = rede(() => okLocal("ok"));
    const r2 = await gerarLocal({ modelo: "texto", reserva: ["claude-haiku"] }, { user: "u", ctx }, deps({ fetchImpl: g as any }));
    expect(r2.local).toBe(true);
  });
  it("o contador em voo volta a zero depois de erro", async () => {
    const f = rede(() => resposta(503, { error: { message: "x" } }));
    await gerarLocal({ modelo: "codigo", reserva: ["claude-sonnet"] }, { user: "u", ctx }, deps({ fetchImpl: f as any }));
    expect(_emVoo["zaeon-local-coder"]).toBe(0);
  });
  it("Contabo E Claude fora → erro sobe pra quem chamou", async () => {
    const f = rede(() => resposta(500, { error: { message: "x" } }), () => resposta(503, { error: { message: "anthropic 503" } }));
    await expect(gerarLocal({ modelo: "texto", reserva: ["claude-haiku"] }, { user: "u", ctx }, deps({ fetchImpl: f as any }))).rejects.toThrow(/anthropic 503/);
  });
});

describe("gerarLocalJson", () => {
  it("JSON com conversa em volta é aproveitado (não gasta Claude à toa)", async () => {
    const f = rede(() => okLocal('Pronto: {"score":0.8} ok'));
    const { valor, res } = await gerarLocalJson<{ score: number }>({ modelo: "codigo", reserva: ["claude-sonnet"] }, { user: "u", ctx }, deps({ fetchImpl: f as any }));
    expect(res.local).toBe(true); expect(valor.score).toBe(0.8);
  });
  it("resposta local sem JSON → Claude", async () => {
    const f = rede(() => okLocal("claro! aqui vai sem json"));
    const { valor, res } = await gerarLocalJson<{ via: string }>({ modelo: "codigo", reserva: ["claude-sonnet"] }, { user: "u", ctx }, deps({ fetchImpl: f as any }));
    expect(res.fallback).toBe("vazio"); expect(valor).toEqual({ via: "claude" });
  });
});
