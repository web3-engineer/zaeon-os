/**
 * lib/llm/envelope.test.ts — o envelope depois de dez/2026: UMA saída (o gateway), DOIS destinos (modelo local e
 * Claude). Aqui fica pinado o que, quebrado, manda conteúdo para um provedor que o dono tirou, ou derruba o Claude
 * com 400 (temperatura, response_format, esforço).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  gerar, gerarJson, gerarJsonRes, ErroLlm, PoolEsgotadoError, POOL_BACKOFF_MAX_MS, INSTRUCAO_JSON,
  corpoDoPedido, chavesDoPedido, esforcoDoPedido, jsonDaResposta, maxTokensDoPedido, prazoDoPedido, retryAfterDoPool,
  semCercaJson, textoJsonValido, _zerarEsforcoRecusado, conteudoDaMensagem, grupoDoPedido, gerarStream, type Deps, type GerarReq,
} from "./envelope";

const ctx = { agentKey: "aura", surface: "estudos" as const };
const ENV = { GATEWAY_URL: "http://litellm:4000/", GATEWAY_KEY_AURA: "sk-aura", GATEWAY_KEY_LOCAL: "sk-local", GATEWAY_MASTER_KEY: "sk-mestra" };
const resposta = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const ok = (content: string, o: { model?: string; id?: string; usage?: unknown; finish?: string } = {}) =>
  resposta(200, {
    model: o.model ?? "claude-sonnet-5-5",
    choices: [{ message: { content }, finish_reason: o.finish ?? "stop" }],
    usage: o.usage ?? { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
  }, { "x-litellm-model-id": o.id ?? "anthropic-sonnet-chat" });
const erro = (status: number, message: string, headers: Record<string, string> = {}) => resposta(status, { error: { message } }, headers);

type Rede = ReturnType<typeof vi.fn<(url: unknown, init?: RequestInit) => Promise<Response>>>;
const rede = (...respostas: (() => Response)[]): Rede => {
  let i = 0;
  return vi.fn(async (_url: unknown, _init?: RequestInit) => respostas[Math.min(i++, respostas.length - 1)]());
};
const corpo = (f: Rede, n = 0) => JSON.parse(String(f.mock.calls[n][1]!.body));
const auth = (f: Rede, n = 0) => (f.mock.calls[n][1]!.headers as Record<string, string>).Authorization;

function deps(f: Rede, over: Partial<Deps> = {}): Deps & { linhas: any[] } {
  const linhas: any[] = [];
  return { fetchImpl: f as unknown as typeof fetch, env: ENV, registrar: async (l: any) => { linhas.push(l); return true; }, ...over, linhas } as any;
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const pegar = async (p: Promise<unknown>): Promise<ErroLlm> => p.then(() => { throw new Error("devia ter falhado"); }, (e) => e as ErroLlm);

beforeEach(() => { _zerarEsforcoRecusado(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

describe("gerar — a única saída é o gateway", () => {
  it("sem GATEWAY_URL → provedor_fora, ZERO fetch (não existe mais 'cair pro Google'); o ledger grava a falha", async () => {
    const f = rede(() => ok("não devia"));
    const d = deps(f, { env: { GATEWAY_KEY_AURA: "k" } });
    const e = await pegar(gerar({ user: "oi", ctx }, d));
    expect(e).toBeInstanceOf(ErroLlm); expect(e.classe).toBe("provedor_fora"); expect(e.provedor).toBe("litellm");
    expect(f).not.toHaveBeenCalled();
    await tick();
    expect(d.linhas).toEqual([expect.objectContaining({ ok: false, erro: "provedor_fora", provedor: "litellm", rota: "gateway", alvo: "anthropic" })]);
  });
  it("gateway ligado mas sem NENHUMA key → auth, zero fetch", async () => {
    const f = rede(() => ok("não devia"));
    const e = await pegar(gerar({ user: "oi", ctx }, deps(f, { env: { GATEWAY_URL: "http://g" } })));
    expect(e.classe).toBe("auth"); expect(f).not.toHaveBeenCalled();
  });
  it("Claude: /v1/chat/completions com a key do agente; usage normalizado (cache à parte); quem serviu vem do gateway", async () => {
    const f = rede(() => ok("olá", { usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120, prompt_tokens_details: { cached_tokens: 40 } } }));
    const d = deps(f);
    const r = await gerar({ system: "s", user: "oi", ctx }, d);
    expect(String(f.mock.calls[0][0])).toBe("http://litellm:4000/v1/chat/completions");
    expect(auth(f)).toBe("Bearer sk-aura");
    expect(r).toMatchObject({ texto: "olá", modelo: "claude-sonnet-5-5", provedor: "litellm", rota: "gateway", alvo: "anthropic", finishReason: "stop" });
    expect(r.usage).toMatchObject({ completionTokens: 20, cachedTokens: 40, totalTokens: 120, reportado: true });
    expect(r.jsonValido).toBeUndefined();
    await tick();
    expect(d.linhas).toEqual([expect.objectContaining({ agentKey: "aura", surface: "estudos", model: "claude-sonnet-5-5", alvo: "anthropic", ok: true, erro: null })]);
  });
  it("sem `model` → o Claude padrão; nome ANTIGO (Gemini, HF, apelido) → o degrau do Claude; `rota: \"vertex\"` é ignorada", async () => {
    const casos: [string | undefined, string][] = [
      [undefined, "claude-sonnet"], ["gemini-2.5-flash", "claude-sonnet"], ["gemini-3.5-flash-lite", "claude-haiku"],
      ["gemini-2.5-pro", "claude-opus"], ["zaeon-hf-pro", "claude-opus"], ["zaeon-flash", "claude-sonnet"], ["openai/gpt-oss-120b", "claude-sonnet"],
    ];
    for (const [pedido, grupo] of casos) {
      const f = rede(() => ok("x"));
      await gerar({ user: "u", model: pedido, rota: "vertex", ctx }, deps(f));
      expect(corpo(f).model, String(pedido)).toBe(grupo);
      expect(String(f.mock.calls[0][0])).toContain("litellm:4000");
    }
  });
  it("CLAUDE_MODELO_PADRAO troca o grupo sem deploy de código", async () => {
    const f = rede(() => ok("x"));
    await gerar({ user: "u", ctx }, deps(f, { env: { ...ENV, CLAUDE_MODELO_PADRAO: "claude-sonnet-novo" } }));
    expect(corpo(f).model).toBe("claude-sonnet-novo");
  });
  it("messages (histórico) viram messages com os roles certos, system na frente", async () => {
    const f = rede(() => ok("x"));
    await gerar({ system: "SYS", messages: [{ role: "user", text: "a" }, { role: "model", text: "b" }], user: "c", ctx }, deps(f));
    expect(corpo(f).messages).toEqual([{ role: "system", content: "SYS" }, { role: "user", content: "a" }, { role: "assistant", content: "b" }, { role: "user", content: "c" }]);
  });
  it("ledger lançando NÃO derruba a chamada", async () => {
    const f = rede(() => ok("vivo"));
    const r = await gerar({ user: "u", ctx }, { fetchImpl: f as unknown as typeof fetch, env: ENV, registrar: async () => { throw new Error("mongo fora"); } });
    expect(r.texto).toBe("vivo");
  });
});

describe("as regras do Claude no corpo do pedido", () => {
  const req = (over: Partial<GerarReq> = {}): GerarReq => ({ system: "s", user: "u", ctx, ...over });
  it("NUNCA manda temperature nem response_format (400 nos modelos atuais); max_tokens sempre vai", () => {
    const c = corpoDoPedido(req({ temperature: 0.9, json: true }), "claude-sonnet", {});
    expect(c).not.toHaveProperty("temperature"); expect(c).not.toHaveProperty("response_format");
    expect(c.max_tokens).toBe(16_000);
  });
  it("json:true vira INSTRUÇÃO no system (com ou sem system de quem chamou)", () => {
    const m1 = corpoDoPedido(req({ json: true }), "claude-haiku", {}).messages as { role: string; content: string }[];
    expect(m1[0]).toEqual({ role: "system", content: `s\n\n${INSTRUCAO_JSON}` });
    const m2 = corpoDoPedido({ user: "u", json: true, ctx }, "claude-haiku", {}).messages as { role: string; content: string }[];
    expect(m2[0]).toEqual({ role: "system", content: INSTRUCAO_JSON });
    expect((corpoDoPedido(req(), "claude-haiku", {}).messages as any[])[0].content).toBe("s");   // sem json: system intacto
  });
  it("o `pensar` da fase vira o esforço: minimal/low → low, medium, high; sem pensar → CLAUDE_ESFORCO_PADRAO (medium)", () => {
    expect(esforcoDoPedido("minimal", {})).toBe("low"); expect(esforcoDoPedido("low", {})).toBe("low");
    expect(esforcoDoPedido("medium", {})).toBe("medium"); expect(esforcoDoPedido("high", {})).toBe("high");
    expect(esforcoDoPedido(undefined, {})).toBe("medium");
    expect(esforcoDoPedido(undefined, { CLAUDE_ESFORCO_PADRAO: "low" })).toBe("low");
    expect(esforcoDoPedido(undefined, { CLAUDE_ESFORCO_PADRAO: "bobagem" })).toBe("medium");
    expect(esforcoDoPedido("high", { CLAUDE_ESFORCO: "0" })).toBeNull();
    expect(corpoDoPedido(req({ pensar: "minimal" }), "claude-haiku", {}).reasoning_effort).toBe("low");
    expect(corpoDoPedido(req({ pensar: "high" }), "claude-opus", { CLAUDE_ESFORCO: "off" })).not.toHaveProperty("reasoning_effort");
  });
  it("max_tokens inclui o pensamento: quem pede pouco ganha o piso (senão a resposta volta vazia)", () => {
    expect(maxTokensDoPedido({ maxOutputTokens: 400 }, {})).toBe(2_048);
    expect(maxTokensDoPedido({ maxOutputTokens: 12_000 }, {})).toBe(12_000);
    expect(maxTokensDoPedido({}, {})).toBe(16_000);
    expect(maxTokensDoPedido({}, { CLAUDE_MAX_TOKENS: "8000" })).toBe(8_000);
  });
  it("prazo: piso por degrau (o Claude pensa antes de escrever); prazo MAIOR de quem chamou é respeitado; local sem piso", () => {
    expect(prazoDoPedido({ timeoutMs: 8_000 }, "claude-haiku", {})).toBe(15_000);
    expect(prazoDoPedido({ timeoutMs: 12_000 }, "claude-sonnet", {})).toBe(45_000);
    expect(prazoDoPedido({ timeoutMs: 20_000 }, "claude-opus", {})).toBe(90_000);
    expect(prazoDoPedido({ timeoutMs: 120_000 }, "claude-sonnet", {})).toBe(120_000);
    expect(prazoDoPedido({ timeoutMs: 12_000 }, "claude-sonnet", { CLAUDE_PRAZO_MIN_PADRAO_MS: "20000" })).toBe(20_000);
    expect(prazoDoPedido({ timeoutMs: 8_000 }, "zaeon-local-lfm2", {})).toBe(8_000);
    expect(prazoDoPedido({ timeoutMs: 8_000 }, "zaeon-pool-lite", {})).toBe(8_000);
    expect(prazoDoPedido({}, "zaeon-local-lfm2", { LLM_TIMEOUT_MS: "30000" })).toBe(30_000);
  });
  it("stream: liga stream + include_usage; `extra` de quem chamou entra por último", () => {
    const c = corpoDoPedido(req({ extra: { metadata: { a: 1 } } }), "claude-sonnet", {}, { stream: true });
    expect(c).toMatchObject({ stream: true, stream_options: { include_usage: true }, metadata: { a: 1 } });
  });
});

describe("modelo LOCAL (zaeon-local-*) — o corpo de antes, e a key que enxerga o grupo", () => {
  it("temperature e response_format vão; esforço e piso de max_tokens NÃO; a key do agente é tentada antes da local", async () => {
    const f = rede(() => ok('{"a":1}', { model: "lfm2-8b", id: "contabo-lfm2" }));
    const d = deps(f);
    const r = await gerar({ user: "u", json: true, model: "zaeon-local-lfm2", maxOutputTokens: 300, pensar: "high", extra: { think: false }, chaveGateway: "sk-explicita", ctx }, d);
    const c = corpo(f);
    expect(c).toMatchObject({ model: "zaeon-local-lfm2", temperature: 0.2, max_tokens: 300, response_format: { type: "json_object" }, think: false });
    expect(c).not.toHaveProperty("reasoning_effort");
    expect((c.messages as any[]).some((m) => String(m.content).includes(INSTRUCAO_JSON))).toBe(false);
    expect(auth(f)).toBe("Bearer sk-explicita");   // a explícita vence
    expect(r.alvo).toBe("contabo"); expect(r.jsonValido).toBe(true);
    expect(chavesDoPedido({ ctx }, true, ENV)).toEqual(["sk-aura", "sk-local", "sk-mestra"]);
    expect(chavesDoPedido({ ctx }, false, ENV)).toEqual(["sk-aura", "sk-mestra"]);
    expect(chavesDoPedido({ ctx, chaveGateway: " sk-aura " }, false, ENV)).toEqual(["sk-aura", "sk-mestra"]);   // sem repetir
  });
  it("local falhou → erro sobe (quem escolhe a reserva no Claude é lib/llm/papeis); NUNCA vira outro modelo sozinho", async () => {
    const f = rede(() => erro(500, "ollama down"));
    const d = deps(f);
    const e = await pegar(gerar({ user: "u", model: "zaeon-local-coder", ctx }, d));
    expect(e.classe).toBe("provedor_fora");
    expect(f.mock.calls.every((c) => JSON.parse(String(c[1]!.body)).model === "zaeon-local-coder")).toBe(true);
    await tick();
    expect(d.linhas).toEqual([expect.objectContaining({ ok: false, alvo: "contabo", model: "zaeon-local-coder" })]);
  });
});

describe("falhas do gateway — classificadas e relançadas (não há segundo provedor)", () => {
  it("503 → provedor_fora; 429 → rate_limit; budget da virtual key → teto; 401 → auth; corpo não-JSON → resposta_nao_json", async () => {
    const casos: [() => Response, string][] = [
      [() => erro(503, "service unavailable"), "provedor_fora"],
      [() => erro(429, "rate limit: tokens per minute"), "rate_limit"],
      [() => erro(400, "Budget has been exceeded! Current cost: 0.51, Max budget: 0.50"), "teto"],
      [() => erro(401, "invalid api key"), "auth"],
      [() => resposta(200, "<html>proxy no caminho</html>"), "resposta_nao_json"],
    ];
    for (const [resp, classe] of casos) {
      const f = rede(resp);
      const d = deps(f);
      const e = await pegar(gerar({ user: "u", ctx }, d));
      expect(e.classe, classe).toBe(classe);
      expect(f, classe).toHaveBeenCalledTimes(1);   // uma tentativa só: nada de "outro provedor"
      await tick();
      expect(d.linhas[0]).toMatchObject({ ok: false, erro: classe, alvo: "anthropic" });
    }
  });
  it("'No deployments available' num grupo do CLAUDE = provedor fora (não é fila do pool)", async () => {
    const e = await pegar(gerar({ user: "u", ctx }, deps(rede(() => erro(429, "No deployments available for selected model, Try again in 60 seconds.")))));
    expect(e).not.toBeInstanceOf(PoolEsgotadoError); expect(e.classe).toBe("provedor_fora");
  });
  it("key do agente SEM o grupo do Claude na allowlist (403) → tenta a próxima (mestra) e serve; 401 de verdade não troca de key", async () => {
    const f = rede(() => erro(403, "key_model_access_denied: key not allowed to access model claude-sonnet"), () => ok("pela mestra"));
    const r = await gerar({ user: "u", ctx }, deps(f));
    expect(r.texto).toBe("pela mestra");
    expect([auth(f, 0), auth(f, 1)]).toEqual(["Bearer sk-aura", "Bearer sk-mestra"]);
    const g = rede(() => erro(401, "invalid api key"), () => ok("não devia"));
    expect((await pegar(gerar({ user: "u", ctx }, deps(g)))).classe).toBe("auth");
    expect(g).toHaveBeenCalledTimes(1);
  });
  it("a última key também sem o modelo → erro de auth (acabaram as keys)", async () => {
    const f = rede(() => erro(403, "key_model_access_denied"));
    const e = await pegar(gerar({ user: "u", ctx }, deps(f)));
    expect(e.classe).toBe("auth"); expect(f).toHaveBeenCalledTimes(2);
  });
  it("o gateway RECUSA o campo de esforço (400) → reenvia sem ele, e não manda mais nas chamadas seguintes", async () => {
    const f = rede(() => erro(400, "anthropic: reasoning_effort is not supported with budget_tokens on this model"), () => ok("ok sem esforço"), () => ok("de novo"));
    const d = deps(f);
    expect((await gerar({ user: "u", pensar: "low", ctx }, d)).texto).toBe("ok sem esforço");
    expect(corpo(f, 0).reasoning_effort).toBe("low"); expect(corpo(f, 1)).not.toHaveProperty("reasoning_effort");
    await gerar({ user: "u", pensar: "high", ctx }, d);
    expect(corpo(f, 2)).not.toHaveProperty("reasoning_effort");
    _zerarEsforcoRecusado();
    expect(corpoDoPedido({ user: "u", pensar: "high", ctx }, "claude-sonnet", {}).reasoning_effort).toBe("high");
  });
  it("400 que NÃO é sobre esforço não é repetido", async () => {
    const f = rede(() => erro(400, "messages: at least one message is required"));
    await pegar(gerar({ user: "u", ctx }, deps(f)));
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("gerarJson — sem response_format, o parse é nosso", () => {
  it("parseia; tira a cerca ```json; aproveita o JSON com frase em volta", async () => {
    for (const texto of ['{"a":1}', '```json\n{"a":1}\n```', 'Aqui está:\n{"a":1}\nEspero ter ajudado.', '```\n{"a":1}\n```']) {
      expect(await gerarJson<{ a: number }>({ user: "u", ctx }, deps(rede(() => ok(texto)))), texto).toEqual({ a: 1 });
    }
    expect(jsonDaResposta('ok: [1,2] fim')).toBe("[1,2]");
    expect(jsonDaResposta("sem json nenhum")).toBe("sem json nenhum");
  });
  it("sempre pede json (instrução no system do Claude)", async () => {
    const f = rede(() => ok('{"a":1}'));
    await gerarJson({ user: "u", ctx }, deps(f));
    expect(corpo(f).messages[0].content).toContain(INSTRUCAO_JSON);
  });
  it("#634: o ``` de DENTRO da resposta (bloco de código) fica — com ou sem a cerca em volta", () => {
    const dentro = '{"nucleo":"veja:\\n```python\\nprint(1)\\n```"}';
    expect(semCercaJson(dentro)).toBe(dentro);
    expect(semCercaJson("```json\n" + dentro + "\n```")).toBe(dentro);
  });
  it("vazio → erro diagnóstico com finishReason; inválido → resposta_nao_json (nunca '{}' silencioso)", async () => {
    const vazio = await pegar(gerarJson({ user: "u", ctx }, deps(rede(() => ok("   ", { finish: "length" })))));
    expect(vazio.classe).toBe("outro"); expect(vazio.message).toMatch(/resposta vazia.*finishReason=length/);
    const invalido = await pegar(gerarJson({ user: "u", ctx }, deps(rede(() => ok('{"a": ')))));
    expect(invalido.classe).toBe("resposta_nao_json"); expect(invalido.message).not.toMatch(/Gemini/);
  });
  it("jsonValido: true/false em json:true (sem lançar no gerar); ausente em json:false; devolve a resposta bruta junto", async () => {
    expect((await gerar({ user: "u", json: true, ctx }, deps(rede(() => ok('{"a":1}'))))).jsonValido).toBe(true);
    expect((await gerar({ user: "u", json: true, ctx }, deps(rede(() => ok("não é json"))))).jsonValido).toBe(false);
    expect(textoJsonValido("")).toBe(false);
    const { valor, res } = await gerarJsonRes<{ a: number }>({ user: "u", ctx }, deps(rede(() => ok('{"a":2}'))));
    expect(valor.a).toBe(2); expect(res.usage.totalTokens).toBe(120);
  });
});

describe("quem serviu (alvo) — só dois valores novos: anthropic e contabo", () => {
  it("o header x-litellm-model-id do gateway decide; sem header, o nome do modelo", async () => {
    expect((await gerar({ user: "u", model: "claude-haiku", ctx }, deps(rede(() => ok("x", { model: "claude-haiku-5-5", id: "anthropic-haiku" }))))).alvo).toBe("anthropic");
    expect((await gerar({ user: "u", model: "zaeon-local-lfm2", ctx }, deps(rede(() => ok("x", { model: "lfm2-8b", id: "contabo-lfm2" }))))).alvo).toBe("contabo");
    const semHeader = resposta(200, { model: "claude-sonnet-5-5", choices: [{ message: { content: "x" } }] });
    expect((await gerar({ user: "u", ctx }, deps(rede(() => semHeader)))).alvo).toBe("anthropic");
  });
  it("o pool (local) que caiu no Claude rápido pelo fallback do gateway aparece como anthropic — o custo não se esconde", async () => {
    const d = deps(rede(() => ok("x", { model: "claude-haiku-5-5", id: "anthropic-haiku" })));
    const r = await gerar({ user: "u", model: "zaeon-pool-lite", ctx }, d);
    expect(r.alvo).toBe("anthropic");
    await tick();
    expect(d.linhas[0]).toMatchObject({ alvo: "anthropic", model: "claude-haiku-5-5", ok: true });
  });
});

describe("PoolEsgotadoError (G4) — o grupo do pool sem quem atenda: a fila adia", () => {
  const POOL = "zaeon-pool-lite";
  it("429 'No deployments available' SEM Retry-After → backoff nosso (60s × 2^tentativa), com teto", async () => {
    const f = () => rede(() => erro(429, "No deployments available for selected model"));
    const e0 = await pegar(gerar({ user: "u", model: POOL, ctx }, deps(f()))) as PoolEsgotadoError;
    expect(e0).toBeInstanceOf(PoolEsgotadoError); expect(e0.classe).toBe("pool_esgotado"); expect(e0.retryAfterMs).toBe(60_000);
    const e3 = await pegar(gerar({ user: "u", model: POOL, tentativa: 3, ctx }, deps(f()))) as PoolEsgotadoError;
    expect(e3.retryAfterMs).toBe(480_000);
    expect(retryAfterDoPool({}, 99)).toBe(POOL_BACKOFF_MAX_MS);
  });
  it("com header retry-after → usa o header; 'try again in N seconds' do corpo também vale", async () => {
    const e = await pegar(gerar({ user: "u", model: POOL, ctx }, deps(rede(() => erro(429, "No deployments available for selected model", { "retry-after": "12" }))))) as PoolEsgotadoError;
    expect(e.retryAfterMs).toBe(12_000);
    expect(retryAfterDoPool({ message: "Try again in 7 seconds" })).toBe(7_000);
  });
  it("429 com retry-after num grupo do pool (sem a frase) também é esgotado; num grupo do Claude continua rate_limit", async () => {
    const r429 = () => erro(429, "rate limit", { "retry-after": "5" });
    expect(await pegar(gerar({ user: "u", model: POOL, ctx }, deps(rede(r429))))).toBeInstanceOf(PoolEsgotadoError);
    const claude = await pegar(gerar({ user: "u", ctx }, deps(rede(r429))));
    expect(claude).not.toBeInstanceOf(PoolEsgotadoError); expect(claude.classe).toBe("rate_limit");
  });
  it("ledger grava ok:false com a classe pool_esgotado e alvo contabo", async () => {
    const d = deps(rede(() => erro(429, "No deployments available for selected model")));
    await pegar(gerar({ user: "u", model: POOL, ctx }, d));
    await tick();
    expect(d.linhas).toEqual([expect.objectContaining({ ok: false, erro: "pool_esgotado", alvo: "contabo", model: POOL })]);
  });
});

describe("anexos — imagem e PDF vão ao Claude dentro do pedido", () => {
  const pdf = { tipo: "pdf" as const, mime: "application/pdf", base64: "JVBERi0x" };
  const foto = { tipo: "imagem" as const, mime: "image/png", base64: "data:image/png;base64,iVBORw0" };
  it("conteudoDaMensagem: sem anexo é a string; com anexo, as partes (anexo ANTES do texto) no formato do LiteLLM", () => {
    expect(conteudoDaMensagem({ role: "user", text: "oi" })).toBe("oi");
    expect(conteudoDaMensagem({ role: "user", text: "o que é isto?", anexos: [pdf, foto] })).toEqual([
      { type: "file", file: { file_data: "data:application/pdf;base64,JVBERi0x" } },
      { type: "image_url", image_url: { url: "data:image/png;base64,iVBORw0", format: "image/png" } },   // prefixo data: repetido não duplica
      { type: "text", text: "o que é isto?" },
    ]);
    expect(conteudoDaMensagem({ role: "user", text: "", anexos: [foto] })).toHaveLength(1);                // sem texto: só o anexo
  });
  it("o anexo do pedido vai na mensagem do usuário, depois do histórico; anexo no histórico fica na mensagem dele", async () => {
    const f = rede(() => ok("li"));
    await gerar({ system: "s", messages: [{ role: "user", text: "primeiro", anexos: [pdf] }, { role: "model", text: "ok" }], user: "e este?", anexos: [foto], ctx }, deps(f));
    const m = corpo(f).messages;
    expect(m.map((x: any) => x.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(m[1].content[0].type).toBe("file"); expect(m[2].content).toBe("ok");
    expect(m[3].content).toEqual([{ type: "image_url", image_url: { url: "data:image/png;base64,iVBORw0", format: "image/png" } }, { type: "text", text: "e este?" }]);
  });
  it("só anexo, sem texto, ainda é um pedido válido (a mensagem do usuário vai)", async () => {
    const f = rede(() => ok("uma foto"));
    await gerar({ user: "", anexos: [foto], ctx }, deps(f));
    expect(corpo(f).messages.at(-1)).toMatchObject({ role: "user", content: [{ type: "image_url" }] });
  });
  it("pedido com anexo que pediu modelo LOCAL ou pool vai ao Claude padrão — o anexo nunca some em silêncio", async () => {
    expect(grupoDoPedido({ model: "zaeon-local-lfm2", anexos: [foto] }, ENV)).toBe("claude-sonnet");
    expect(grupoDoPedido({ model: "zaeon-pool-lite", messages: [{ role: "user", text: "x", anexos: [pdf] }] }, ENV)).toBe("claude-sonnet");
    expect(grupoDoPedido({ model: "zaeon-local-lfm2" }, ENV)).toBe("zaeon-local-lfm2");                   // sem anexo: fica local
    expect(grupoDoPedido({ model: "claude-haiku", anexos: [foto] }, ENV)).toBe("claude-haiku");           // já é Claude: respeita o degrau
    const f = rede(() => ok("vi"));
    await gerar({ user: "olha", model: "zaeon-local-lfm2", anexos: [foto], ctx }, deps(f));
    expect(corpo(f).model).toBe("claude-sonnet");
    expect(corpo(f).temperature).toBeUndefined();                                                          // regras do Claude, não as do local
  });
});

describe("ferramentas — function calling pelo gateway", () => {
  const abrir = { name: "open_room", description: "abre uma sala", parameters: { type: "OBJECT", properties: { sala: { type: "STRING" } }, required: ["sala"] } };
  it("manda `tools` em JSON Schema e devolve as chamadas que o modelo pediu (texto pode vir vazio)", async () => {
    const f = rede(() => resposta(200, { model: "claude-sonnet-5-5", choices: [{ message: { content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "open_room", arguments: '{"sala":"estudos"}' } }] }, finish_reason: "tool_calls" }], usage: { prompt_tokens: 9, completion_tokens: 4, total_tokens: 13 } }));
    const r = await gerar({ user: "abre a sala de estudos", ferramentas: [abrir], ctx }, deps(f));
    expect(corpo(f).tools).toEqual([{ type: "function", function: { name: "open_room", description: "abre uma sala", parameters: { type: "object", properties: { sala: { type: "string" } }, required: ["sala"] } } }]);
    expect(corpo(f).tool_choice).toBeUndefined();                    // o Claude recusa escolha forçada: fica no automático
    expect(r.texto).toBe(""); expect(r.chamadas).toEqual([{ nome: "open_room", args: { sala: "estudos" } }]);
  });
  it("sem ferramentas no pedido não vai `tools`; resposta só de texto não traz `chamadas`", async () => {
    const f = rede(() => ok("olá"));
    const r = await gerar({ user: "oi", ctx }, deps(f));
    expect(corpo(f).tools).toBeUndefined(); expect(r.chamadas).toBeUndefined();
  });
});

describe("gerarStream — texto corrido em stream", () => {
  const sse = (eventos: unknown[]) => {
    const enc = new TextEncoder();
    return new Response(new ReadableStream<Uint8Array>({ start(c) { for (const e of eventos) c.enqueue(enc.encode(`data: ${typeof e === "string" ? e : JSON.stringify(e)}\n\n`)); c.close(); } }),
      { status: 200, headers: { "content-type": "text/event-stream", "x-litellm-model-id": "anthropic-sonnet-chat" } });
  };
  const pedaco = (content: string) => ({ model: "claude-sonnet-5-5", choices: [{ delta: { content } }] });
  const fim = { model: "claude-sonnet-5-5", choices: [{ delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 } };
  it("Claude: pede stream e entrega o texto acumulado a cada pedaço", async () => {
    const f = rede(() => sse([pedaco("A mi"), pedaco("tose"), fim, "[DONE]"]));
    const vistos: string[] = [];
    const r = await gerarStream({ user: "explique", ctx }, (t) => vistos.push(t), deps(f));
    expect(corpo(f).stream).toBe(true);
    expect(vistos).toEqual(["A mi", "A mitose"]); expect(r.texto).toBe("A mitose");
  });
  it("modelo local não tem stream aqui: uma chamada normal e o texto inteiro de uma vez", async () => {
    const f = rede(() => ok("resposta local", { model: "zaeon-local-lfm2", id: "contabo-lfm2" }));
    const vistos: string[] = [];
    await gerarStream({ user: "oi", model: "zaeon-local-lfm2", ctx }, (t) => vistos.push(t), deps(f));
    expect(corpo(f).stream).toBeUndefined(); expect(vistos).toEqual(["resposta local"]);
  });
  it("com ferramentas vai inteira (a resposta pode ser só uma chamada) — e a chamada volta", async () => {
    const f = rede(() => resposta(200, { model: "claude-sonnet-5-5", choices: [{ message: { content: "", tool_calls: [{ function: { name: "x", arguments: "{}" } }] }, finish_reason: "tool_calls" }] }));
    const vistos: string[] = [];
    const r = await gerarStream({ user: "faz", ferramentas: [{ name: "x" }], ctx }, (t) => vistos.push(t), deps(f));
    expect(corpo(f).stream).toBeUndefined(); expect(vistos).toEqual([]); expect(r.chamadas).toEqual([{ nome: "x", args: {} }]);
  });
  it("stream que volta vazio → a chamada normal responde (uma vez)", async () => {
    const f = rede(() => sse([fim, "[DONE]"]), () => ok("texto inteiro"));
    const vistos: string[] = [];
    const r = await gerarStream({ user: "oi", ctx }, (t) => vistos.push(t), deps(f));
    expect(f).toHaveBeenCalledTimes(2); expect(r.texto).toBe("texto inteiro"); expect(vistos).toEqual(["texto inteiro"]);
  });
});

