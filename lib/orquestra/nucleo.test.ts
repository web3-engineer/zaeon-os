import { describe, it, expect, vi } from "vitest";
import { criarPrazo, esperar, correrContraPrazo, PrazoEsgotado, ehPrazo } from "@/lib/orquestra/prazo";
import { INSTRUCAO_JSON, MODELOS, atrasoDeRetry, chavesDoGateway, corpoDoPedido, criarChamarModelo, esforcoDaOrquestra, lerRetryAfter, rotasDisponiveis, semPensamento, type PedidoModelo } from "@/lib/orquestra/provedores";
import { criarCaixa, paraJsonSchema } from "@/lib/orquestra/ferramentas";
import type { ToolDef } from "@/lib/agent/runtime";

const LEDGER = { agentKey: "aura", surface: "estudos" as const, taskId: "a".repeat(24), phase: "orquestra" };

describe("prazo · cancelamento de verdade", () => {
  it("filho nunca vive além do pai e cai junto com ele", async () => {
    const pai = criarPrazo(50);
    const filho = pai.filho(10_000);
    expect(filho.ate).toBeLessThanOrEqual(pai.ate);
    await new Promise((r) => setTimeout(r, 80));
    expect(pai.signal.aborted).toBe(true);
    expect(filho.signal.aborted).toBe(true);
    expect(ehPrazo(filho.signal.reason)).toBe(true);
  });

  it("abortar o signal externo (aluno fechou a aba) derruba a árvore", () => {
    const ctrl = new AbortController();
    const p = criarPrazo(60_000, ctrl.signal);
    const neto = p.filho(60_000).filho(60_000);
    ctrl.abort(new Error("cliente saiu"));
    expect(neto.signal.aborted).toBe(true);
  });

  it("esperar acorda com erro quando o prazo cai (backoff nunca dorme além do prazo)", async () => {
    const p = criarPrazo(20);
    await expect(esperar(5_000, p)).rejects.toBeInstanceOf(PrazoEsgotado);
  });

  it("correrContraPrazo desiste da promessa que não aceita signal", async () => {
    const p = criarPrazo(20);
    const nunca = new Promise<number>(() => {});
    await expect(correrContraPrazo(nunca, p)).rejects.toBeInstanceOf(PrazoEsgotado);
    await expect(correrContraPrazo(Promise.resolve(7), criarPrazo(1_000))).resolves.toBe(7);
  });
});

describe("provedores · o Claude pelo gateway: retry, keys e cancelamento", () => {
  const env = { GATEWAY_URL: "http://gw:4000/", GATEWAY_KEY_AURA: "sk-aura", GATEWAY_MASTER_KEY: "sk-mestra" };
  const ok = (corpo: unknown) => new Response(JSON.stringify(corpo), { status: 200, headers: { "content-type": "application/json" } });
  const resposta = (msg: Record<string, unknown>, usage = { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 }) =>
    ok({ model: "claude-opus", choices: [{ message: msg, finish_reason: "stop" }], usage });
  const pedido = (extra: Partial<PedidoModelo> = {}): PedidoModelo => ({
    modelo: "claude-opus", mensagens: [{ role: "user", content: "oi" }], prazo: criarPrazo(30_000), ledger: LEDGER, ...extra,
  });
  const corpoDe = (f: ReturnType<typeof vi.fn>, n = 0) => JSON.parse(f.mock.calls[n][1].body);

  it("Retry-After em segundos e em data HTTP", () => {
    expect(lerRetryAfter("2")).toBe(2_000);
    expect(lerRetryAfter(new Date(Date.now() + 3_000).toUTCString())).toBeGreaterThan(1_000);
    expect(lerRetryAfter(null)).toBeNull();
    expect(atrasoDeRetry(0, 1_000, () => 0)).toBe(1_000);
    expect(atrasoDeRetry(3, null, () => 0.999)).toBeLessThanOrEqual(20_000);
  });

  it("os três modelos são os degraus do Claude no gateway; o grupo pode ser trocado por env", () => {
    expect(Object.keys(MODELOS)).toEqual(["claude-opus", "claude-sonnet", "claude-haiku"]);
    expect(MODELOS["claude-opus"].rotas[0].modelo({})).toBe("claude-opus");
    expect(MODELOS["claude-haiku"].rotas[0].modelo({ ORQ_MODELO_HAIKU: "claude-haiku-teste" })).toBe("claude-haiku-teste");
    expect(chavesDoGateway(env, "aura")).toEqual(["sk-aura", "sk-mestra"]);
    expect(chavesDoGateway({ GATEWAY_MASTER_KEY: "m" })).toEqual(["m"]);
  });

  it("429 tenta de novo NO MESMO modelo, respeitando Retry-After, e grava o ledger com o id da tarefa", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response("calma", { status: 429, headers: { "retry-after": "0" } }))
      .mockResolvedValueOnce(resposta({ content: "olá" }));
    const registrar = vi.fn();
    const chamar = criarChamarModelo({ env, fetchImpl, registrar, aleatorio: () => 0 });
    const r = await chamar(pedido());
    expect(r.conteudo).toBe("olá");
    expect(r.provedor).toBe("gateway");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(String(fetchImpl.mock.calls[0][0])).toBe("http://gw:4000/v1/chat/completions");
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe("Bearer sk-aura");
    expect(corpoDe(fetchImpl, 1).model).toBe("claude-opus");
    expect(registrar.mock.calls.map((c) => c[0].ok)).toEqual([false, true]);
    expect(registrar.mock.calls[1][0]).toMatchObject({ taskId: LEDGER.taskId, provedor: "litellm", rota: "gateway", alvo: "anthropic", phase: "orquestra" });
  });

  it("key do agente sem acesso (401/403) → o MESMO modelo com a key mestra; nunca outro provedor", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response("key_model_access_denied", { status: 403 }))
      .mockResolvedValueOnce(resposta({ content: "pela mestra" }));
    const r = await criarChamarModelo({ env, fetchImpl })(pedido());
    expect(r.conteudo).toBe("pela mestra");
    expect(fetchImpl.mock.calls[1][1].headers.Authorization).toBe("Bearer sk-mestra");
    expect(String(fetchImpl.mock.calls[1][0])).toBe("http://gw:4000/v1/chat/completions");
    expect(corpoDe(fetchImpl, 1).model).toBe("claude-opus");
  });

  it("400 é erro do pedido: não insiste", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("bad", { status: 400 }));
    await expect(criarChamarModelo({ env, fetchImpl })(pedido())).rejects.toThrow(/requisicao/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("o corpo segue as regras do Claude: max_tokens com folga, esforço, sem temperature nem response_format", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => resposta({ content: "{}" }));
    const ferramentas = [{ name: "web_search", description: "busca", parameters: { type: "object", properties: {} } }];
    await criarChamarModelo({ env, fetchImpl })(pedido({ temperatura: 0.3, maxTokens: 1_000, json: true, ferramentas, mensagens: [{ role: "system", content: "s" }, { role: "user", content: "oi" }] }));
    const c = corpoDe(fetchImpl);
    expect(c.temperature).toBeUndefined();
    expect(c.response_format).toBeUndefined();
    expect(c.tool_choice).toBeUndefined();
    expect(c.reasoning_effort).toBe("medium");
    expect(c.max_tokens).toBe(9_000);
    expect(c.messages[0].content).toBe(`s\n\n${INSTRUCAO_JSON}`);
    expect(c.tools).toHaveLength(1);

    // conclusão forçada: as MESMAS ferramentas, proibidas (tirar as ferramentas mudaria o prefixo do pensamento)
    await criarChamarModelo({ env, fetchImpl })(pedido({ ferramentas, proibirFerramentas: true }));
    expect(corpoDe(fetchImpl, 1)).toMatchObject({ tool_choice: "none" });
    expect(corpoDe(fetchImpl, 1).tools).toHaveLength(1);

    // ORQ_ESFORCO=0 não manda o campo nem a folga; sem system, a instrução de JSON vira o system
    expect(esforcoDaOrquestra({ ORQ_ESFORCO: "0" })).toBeNull();
    const semEsforco = corpoDoPedido({ mensagens: [{ role: "user", content: "oi" }], json: true }, "claude-haiku", { ORQ_ESFORCO: "off" });
    expect(semEsforco).toMatchObject({ model: "claude-haiku", max_tokens: 4_000, messages: [{ role: "system", content: INSTRUCAO_JSON }, { role: "user", content: "oi" }] });
    expect(semEsforco.reasoning_effort).toBeUndefined();
  });

  it("gateway que não conhece o campo de esforço: refaz sem ele e não manda mais", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response("unknown parameter: reasoning_effort", { status: 400 }))
      .mockImplementation(async () => resposta({ content: "ok" }));
    const chamar = criarChamarModelo({ env, fetchImpl });
    expect((await chamar(pedido())).conteudo).toBe("ok");
    expect(corpoDe(fetchImpl, 1).reasoning_effort).toBeUndefined();
    await chamar(pedido());
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(corpoDe(fetchImpl, 2).reasoning_effort).toBeUndefined();
  });

  it("lê tool_calls, separa cache no uso e devolve os blocos de pensamento", async () => {
    const blocos = [{ type: "thinking", thinking: "", signature: "abc" }];
    const fetchImpl = vi.fn().mockResolvedValue(resposta(
      { content: null, reasoning_content: "pensei", thinking_blocks: blocos, tool_calls: [{ id: "c1", function: { name: "web_search", arguments: '{"query":"x"}' } }] },
      { prompt_tokens: 100, completion_tokens: 10, total_tokens: 110, prompt_tokens_details: { cached_tokens: 40 } } as any,
    ));
    const r = await criarChamarModelo({ env, fetchImpl })(pedido());
    expect(r.chamadas).toEqual([{ id: "c1", nome: "web_search", bruto: '{"query":"x"}', args: { query: "x" } }]);
    expect(r.raciocinio).toBe("pensei");
    expect(r.blocosDePensamento).toEqual(blocos);
    expect(r.semPensamento).toBeUndefined();
    expect(r.uso).toMatchObject({ promptTokens: 60, cachedTokens: 40, completionTokens: 10 });
  });

  it("os blocos de pensamento voltam INTACTOS; se o gateway recusar, refaz sem nenhum e avisa", async () => {
    const blocos = [{ type: "thinking", thinking: "", signature: "abc" }];
    const msgs: PedidoModelo["mensagens"] = [
      { role: "user", content: "oi" },
      { role: "assistant", content: null, thinking_blocks: blocos, tool_calls: [{ id: "c1", type: "function", function: { name: "web_search", arguments: "{}" } }] },
      { role: "tool", tool_call_id: "c1", content: "achei" },
    ];
    const f1 = vi.fn().mockResolvedValue(resposta({ content: "a" }));
    await criarChamarModelo({ env, fetchImpl: f1 })(pedido({ mensagens: msgs }));
    expect(corpoDe(f1).messages[1].thinking_blocks).toEqual(blocos);

    const f2 = vi.fn()
      .mockResolvedValueOnce(new Response("thinking block is bound to a different conversation", { status: 400 }))
      .mockResolvedValueOnce(resposta({ content: "sem blocos" }));
    const r = await criarChamarModelo({ env, fetchImpl: f2 })(pedido({ mensagens: msgs }));
    expect(r).toMatchObject({ conteudo: "sem blocos", semPensamento: true });
    expect(corpoDe(f2, 1).messages[1].thinking_blocks).toBeUndefined();
    expect(corpoDe(f2, 1).messages[1].tool_calls).toHaveLength(1);
    expect(semPensamento(msgs)[1]).not.toHaveProperty("thinking_blocks");
    expect(msgs[1]).toHaveProperty("thinking_blocks"); // pura: não mexe no original
  });

  it("o fetch recebe o signal do prazo: prazo caído aborta a chamada em voo", async () => {
    let sinal: AbortSignal | undefined;
    const fetchImpl = vi.fn((_u: string, init: RequestInit) => {
      sinal = init.signal as AbortSignal;
      return new Promise<Response>((_, rej) => sinal!.addEventListener("abort", () => rej(sinal!.reason)));
    });
    await expect(criarChamarModelo({ env, fetchImpl: fetchImpl as any })(pedido({ prazo: criarPrazo(30) }))).rejects.toBeInstanceOf(PrazoEsgotado);
    expect(sinal?.aborted).toBe(true);
  });

  it("sem gateway ou sem key: sem rota (chave de laboratório de fora não conta)", async () => {
    expect(rotasDisponiveis("claude-sonnet", {})).toEqual([]);
    expect(rotasDisponiveis("claude-sonnet", { GATEWAY_URL: "http://gw:4000" })).toEqual([]);
    expect(rotasDisponiveis("claude-sonnet", { DEEPSEEK_API_KEY: "k", MOONSHOT_API_KEY: "k", OPENROUTER_API_KEY: "k", HF_TOKEN: "k" })).toEqual([]);
    expect(rotasDisponiveis("claude-sonnet", env)).toHaveLength(1);
    await expect(criarChamarModelo({ env: {} })(pedido({ modelo: "claude-sonnet" }))).rejects.toThrow(/sem_rota/);
    await expect(criarChamarModelo({ env: { GATEWAY_URL: "http://gw:4000" } })(pedido({ modelo: "claude-sonnet" }))).rejects.toThrow(/sem_rota/);
  });
});

describe("caixa de ferramentas · as nossas tools, com chave de evidência", () => {
  const def = (name: string, risk: ToolDef["risk"] = "read"): ToolDef => ({
    name, risk, runtime: "ts", minPlan: "free",
    schema: { name, description: `faz ${name}`, parameters: { type: "OBJECT" as any, properties: { query: { type: "STRING" as any } }, required: ["query"] } },
    run: async () => ({ ok: true, provenance: {} }),
  });
  const ctx: any = { plan: "free", execMode: "auto" };

  it("schema do Gemini vira JSON Schema minúsculo", () => {
    expect(paraJsonSchema({ type: "OBJECT", properties: { q: { type: "STRING" }, n: { type: "ARRAY", items: { type: "NUMBER" } } } }))
      .toEqual({ type: "object", properties: { q: { type: "string" }, n: { type: "array", items: { type: "number" } } } });
  });

  it("só leitura entra; studio/research nunca", () => {
    const caixa = criarCaixa(ctx, { ferramentasDoTurno: () => [def("web_search"), def("write_file", "write"), def("studio_generate")] });
    expect(caixa.visiveis().map((v) => v.name)).toEqual(["web_search"]);
  });

  it("achados ganham [E#] estáveis; fonte repetida reusa a chave; consulta repetida não roda de novo", async () => {
    const executarTool = vi.fn(async (_n: string, a: any) => ({
      ok: true, provenance: {},
      findings: [
        { claim: `paper sobre ${a.query}`, source: { title: "Paper A", url: "https://doi.org/1?utm=x" }, confidence: "alta" as const },
        { claim: "paper B", source: { title: "Paper B", url: "https://doi.org/2" }, confidence: "alta" as const },
      ],
    }));
    const caixa = criarCaixa(ctx, { ferramentasDoTurno: () => [def("literature_search")], executarTool });
    const p = criarPrazo(5_000);
    const o1 = await caixa.executar("literature_search", { query: "crispr" }, "a1", p);
    expect(o1).toContain("[E1]");
    expect(o1).toContain("[E2]");
    await caixa.executar("literature_search", { query: "crispr em milho" }, "a2", p);
    expect(caixa.evidencias().map((e) => e.chave)).toEqual(["E1", "E2"]); // mesmas URLs → mesmas chaves
    const o3 = await caixa.executar("literature_search", { query: "crispr" }, "a3", p);
    expect(o3).toMatch(/consulta repetida/);
    expect(executarTool).toHaveBeenCalledTimes(2);
  });

  it("falha de tool vira OBSERVAÇÃO (o laço segue); tool inexistente e teto também", async () => {
    const caixa = criarCaixa(ctx, {
      ferramentasDoTurno: () => [def("web_search")],
      executarTool: async () => ({ ok: false, error: "provedor fora", code: "web_unavailable", provenance: {} }),
      maxChamadas: 1,
    });
    const p = criarPrazo(5_000);
    expect(await caixa.executar("web_search", { query: "a" }, "x", p)).toMatch(/falhou \(web_unavailable\)/);
    expect(await caixa.executar("nao_existe", {}, "x", p)).toMatch(/não existe/);
    expect(await caixa.executar("web_search", { query: "b" }, "x", p)).toMatch(/Limite de 1/);
  });

  it("importar remapeia evidência de fora pra chave nossa", () => {
    const caixa = criarCaixa(ctx, { ferramentasDoTurno: () => [] });
    const mapa = caixa.importar([{ chave: "E9", claim: "c", source: { title: "T", url: "https://x" }, ferramenta: "http:x", agente: "py" }]);
    expect(mapa.get("E9")).toBe("E1");
    expect(caixa.existe("E1")).toBe(true);
  });
});
