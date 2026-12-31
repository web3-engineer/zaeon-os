import { describe, it, expect, vi, beforeEach } from "vitest";
import { gerarPapel, gerarPapelJson, papelLocalLigado, limparPensamento, chaveLocal, _emVoo, PAPEIS } from "./papeis";
import type { Deps } from "./envelope";

const ctx = { agentKey: "aura", surface: "estudos" as const };
const ENV = { GATEWAY_URL: "http://litellm:4000", GATEWAY_KEY_LOCAL: "sk-local", GATEWAY_KEY_AURA: "sk-aura" };
const resposta = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const okLocal = (content: string) => resposta(200, { model: "gpt-oss-20b", choices: [{ message: { content }, finish_reason: "stop" }], usage: { prompt_tokens: 50, completion_tokens: 5, total_tokens: 55 } }, { "x-litellm-model-id": "contabo-geral" });

const okClaude = (content = '{"via":"claude"}') => resposta(200, { model: "claude-haiku-5-5", choices: [{ message: { content }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }, { "x-litellm-model-id": "anthropic-haiku" });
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

beforeEach(() => { _emVoo.curto = 0; _emVoo.artefato = 0; vi.spyOn(console, "warn").mockImplementation(() => {}); });

describe("papelLocalLigado — flag por papel", () => {
  it("ligado por default com gateway + key; '0'/'off' desliga só aquele papel", () => {
    expect(papelLocalLigado("curto", ENV)).toBe(true);
    expect(papelLocalLigado("curto", { ...ENV, LOCAL_CURTO: "0" })).toBe(false);
    expect(papelLocalLigado("artefato", { ...ENV, LOCAL_CURTO: "0" })).toBe(true);
    expect(papelLocalLigado("artefato", { ...ENV, LOCAL_ARTEFATO: "off" })).toBe(false);
  });
  it("sem GATEWAY_URL ou sem key que enxergue zaeon-local-* → desligado (a key do agente não serve)", () => {
    expect(papelLocalLigado("curto", { GATEWAY_KEY_LOCAL: "k" })).toBe(false);
    expect(papelLocalLigado("curto", { GATEWAY_URL: "http://g", GATEWAY_KEY_AURA: "k" })).toBe(false);
    expect(chaveLocal({ GATEWAY_MASTER_KEY: "m" })).toBe("m");
    expect(chaveLocal({ GATEWAY_MASTER_KEY: "m", GATEWAY_KEY_LOCAL: "l" })).toBe("l");
  });
});

describe("gerarPapel — escolha do modelo local", () => {
  it("curto → zaeon-local-lfm2 (LFM2-8B-A1B) no gateway, key local; ledger alvo contabo", async () => {
    const f = rede(() => okLocal('{"estudavel":true}'));
    const d = deps({ fetchImpl: f as any });
    const r = await gerarPapel("curto", { system: "s", user: "pergunta", json: true, ctx }, d);
    expect(r.texto).toBe('{"estudavel":true}'); expect(r.alvo).toBe("contabo"); expect(r.fallback).toBeUndefined();
    const [url, init] = (f.mock.calls[0] as any);
    expect(url).toBe("http://litellm:4000/v1/chat/completions");
    expect(init.headers.Authorization).toBe("Bearer sk-local");
    const body = JSON.parse(init.body);
    expect(body.model).toBe("zaeon-local-lfm2"); expect(body.reasoning_effort).toBeUndefined();
    expect(body.messages.at(-1).content).toBe("pergunta");
    expect(modelos(f)).toEqual(["zaeon-local-lfm2"]);   // a reserva nem é chamada
    await tick();
    expect(d.linhas).toHaveLength(1); expect(d.linhas[0]).toMatchObject({ alvo: "contabo", ok: true, phase: "curto" });
  });
  it("systemReserva: o local vai sem system (só o user)", async () => {
    const f = rede(() => okLocal("ok"));
    const r = await gerarPapel("curto", { user: "oi", systemReserva: "classifique", ctx }, deps({ fetchImpl: f as any }));
    expect(corpoDe(f.mock.calls[0][1]).messages).toEqual([{ role: "user", content: "oi" }]);
    expect(r.texto).toBe("ok");
  });
  it("tira o <think> que o Qwen3 às vezes devolve no conteúdo", async () => {
    expect(limparPensamento("<think>hmm\nok</think>\n{\"a\":1}")).toBe('{"a":1}');
    expect(limparPensamento("<think>sem fim")).toBe("");
    expect(limparPensamento("Okay, let's see...</think>\n{\"a\":1}")).toBe('{"a":1}'); // o <think> abriu no template
    expect(limparPensamento("Okay, let's see. The user wants")).toBe("Okay, let's see. The user wants"); // sem marca: o aceita() decide
  });
});

describe("gerarPapel — a reserva é o Claude rápido (não há Google atrás)", () => {
  it("a reserva de todo papel é um modelo do Claude", () => {
    for (const p of Object.values(PAPEIS)) for (const m of p.reserva()) expect(m).toMatch(/^claude-/);
    expect(PAPEIS.curto.reserva()).toEqual(["claude-haiku"]);
  });
  it("Contabo 500 → Claude rápido na mesma chamada, com a key do agente; ledger: contabo ok:false + anthropic ok:true", async () => {
    const f = rede(() => resposta(500, { error: { message: "ollama down" } }));
    const d = deps({ fetchImpl: f as any });
    const r = await gerarPapel("curto", { system: "s", user: "u", ctx }, d);
    expect(r.fallback).toBe("erro"); expect(r.alvo).toBe("anthropic"); expect(r.texto).toBe('{"via":"claude"}');
    expect(modelos(f)).toEqual(["zaeon-local-lfm2", "claude-haiku"]);
    expect((f.mock.calls[1][1]!.headers as any).Authorization).toBe("Bearer sk-aura");
    await tick();
    expect(d.linhas.map((l) => [l.alvo, l.ok])).toEqual([["contabo", false], ["anthropic", true]]);
  });
  it("timeout local → Claude", async () => {
    const f = rede(() => { throw Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" }); });
    const r = await gerarPapel("curto", { user: "u", ctx }, deps({ fetchImpl: f as any }));
    expect(r.fallback).toBe("erro"); expect(r.alvo).toBe("anthropic");
  });
  it("resposta vazia (ou só pensamento) → Claude", async () => {
    const f = rede(() => okLocal("<think>pensando…</think>"));
    const r = await gerarPapel("curto", { user: "u", ctx }, deps({ fetchImpl: f as any }));
    expect(r.fallback).toBe("vazio"); expect(r.alvo).toBe("anthropic");
  });
  it("resposta que o chamador não aceita (JSON quebrado) → Claude", async () => {
    const f = rede(() => okLocal("claro! aqui vai"));
    const { valor, res } = await gerarPapelJson<{ via: string }>("curto", { user: "u", ctx }, deps({ fetchImpl: f as any }));
    expect(res.fallback).toBe("vazio"); expect(valor).toEqual({ via: "claude" });
  });
  it("JSON com conversa em volta do 4B é aproveitado (não gasta Claude à toa)", async () => {
    const f = rede(() => okLocal('Resposta: {"score":0.8} pronto'));
    const { valor, res } = await gerarPapelJson<{ score: number }>("curto", { user: "u", ctx }, deps({ fetchImpl: f as any }));
    expect(res.alvo).toBe("contabo"); expect(valor.score).toBe(0.8);
    expect(modelos(f)).toEqual(["zaeon-local-lfm2"]);
  });
  it("flag desligada → Claude direto, ZERO chamada à Contabo", async () => {
    const f = rede(() => okLocal("não devia"));
    const r = await gerarPapel("curto", { user: "u", ctx }, deps({ fetchImpl: f as any, env: { ...ENV, LOCAL_CURTO: "0" } }));
    expect(modelos(f)).toEqual(["claude-haiku"]); expect(r.fallback).toBe("desligado"); expect(r.alvo).toBe("anthropic");
  });
  it("teto em voo: com o papel ocupado vai direto pro Claude (não enfileira na CPU)", async () => {
    _emVoo.curto = PAPEIS.curto.maxEmVoo;
    const f = rede(() => okLocal("não devia"));
    const r = await gerarPapel("curto", { user: "u", ctx }, deps({ fetchImpl: f as any }));
    expect(modelos(f)).toEqual(["claude-haiku"]); expect(r.fallback).toBe("ocupado");
  });
  it("o contador em voo volta a zero depois de erro", async () => {
    const f = rede(() => resposta(503, { error: { message: "x" } }));
    await gerarPapel("curto", { user: "u", ctx }, deps({ fetchImpl: f as any }));
    expect(_emVoo.curto).toBe(0);
  });
  it("systemReserva só entra na reserva (o local vai só com o user)", async () => {
    const f = rede(() => resposta(500, { error: { message: "x" } }), () => okClaude("safe"));
    const r = await gerarPapel("curto", { user: "oi", systemReserva: "SYS", ctx }, deps({ fetchImpl: f as any }));
    expect(r.texto).toBe("safe");
    expect(corpoDe(f.mock.calls[0][1]).messages[0].role).toBe("user");
    expect(corpoDe(f.mock.calls[1][1]).messages[0]).toEqual({ role: "system", content: "SYS" });
  });
  it("Contabo E Claude fora → erro sobe pra quem chamou (eles são best-effort e engolem)", async () => {
    const f = rede(() => resposta(500, { error: { message: "x" } }), () => resposta(503, { error: { message: "anthropic 503" } }));
    await expect(gerarPapel("curto", { user: "u", ctx }, deps({ fetchImpl: f as any }))).rejects.toThrow(/anthropic 503/);
  });
});

describe("papel artefato (Studio em segundo plano)", () => {
  it("vai pro zaeon-local-lfm2 com 5 min de teto; LOCAL_ARTEFATO=0 manda direto pro Claude", async () => {
    _emVoo.artefato = 0;
    expect(PAPEIS.artefato.modeloLocal).toBe("zaeon-local-lfm2");
    expect(PAPEIS.artefato.timeoutMs).toBe(300_000);
    const f = rede(() => okLocal('{"items":[]}'));
    const r = await gerarPapel("artefato", { user: "u", json: true, ctx }, deps({ fetchImpl: f as any }));
    expect(modelos(f)).toEqual(["zaeon-local-lfm2"]);
    expect(r.alvo).toBe("contabo");
    const g = rede(() => okLocal("não devia"));
    const r2 = await gerarPapel("artefato", { user: "u", ctx }, deps({ fetchImpl: g as any, env: { ...ENV, LOCAL_ARTEFATO: "0" } }));
    expect(modelos(g)).toEqual(["claude-haiku"]); expect(r2.fallback).toBe("desligado");
  });
});
