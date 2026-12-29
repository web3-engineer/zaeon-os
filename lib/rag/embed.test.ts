import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { criarEmbedLocal, criarEmbedMemoria, embedLocalLigado, embedRag, colunaVetor, INSTRUCAO_MEMORIA, LOTE_EMBED_LOCAL, MAX_CHARS_EMBED_LOCAL, MAX_CHARS_EMBED_MEMORIA, RAG_EMBED_DIM } from "./embed";

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { vi.unstubAllGlobals(); });

const respostaLocal = (n: number, dim = RAG_EMBED_DIM) =>
  new Response(JSON.stringify({ data: Array.from({ length: n }, (_, i) => ({ index: i, embedding: Array.from({ length: dim }, () => i) })) }), { status: 200 });

describe("embedLocal (Qwen3 na Contabo)", () => {
  const env = { CONTABO_LLM_URL: "http://100.0.0.1:4000/", CONTABO_LLM_KEY: "sk-x" };

  it("é o ÚNICO embedder: `RAG_EMBED` não decide mais nada e a coluna é sempre a nossa", () => {
    expect(RAG_EMBED_DIM).toBe(1024);
    for (const env of [{ RAG_EMBED: "local" }, {}, { RAG_EMBED: "vertex" }, { RAG_EMBED: "0" }]) {
      expect(embedLocalLigado(env)).toBe(true);
      expect(colunaVetor(env)).toBe("embedding_local");
    }
  });

  it("chama /v1/embeddings do LiteLLM com a chave; documento vai cru pro servidor de LOTE", async () => {
    const f = vi.fn(async () => respostaLocal(2));
    const v = await criarEmbedLocal(env, f as any)(["a", "b"], "documento");
    expect(v).toHaveLength(2);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://100.0.0.1:4000/v1/embeddings");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-x");
    expect(JSON.parse(String(init.body))).toEqual({ model: "zaeon-embed-lote", input: ["a", "b"] });
  });

  it("pergunta leva a instrução do Qwen3; URL com /v1 não duplica", async () => {
    const f = vi.fn(async () => respostaLocal(1));
    await criarEmbedLocal({ ...env, CONTABO_LLM_URL: "http://h:4000/v1" }, f as any)(["qual a taxa?"], "pergunta");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://h:4000/v1/embeddings");
    // literal de propósito (não a constante): a instrução é a do treino do Qwen3; mudar a constante tem de quebrar aqui
    expect(JSON.parse(String(init.body))).toEqual({
      model: "zaeon-embed",
      input: ["Instruct: Given a student's question, retrieve passages from their study documents that answer it\nQuery: qual a taxa?"],
    });
  });

  it("lotes de LOTE_EMBED_LOCAL e ordem pelo `index`", async () => {
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      const n = JSON.parse(String(init.body)).input.length;
      // devolve invertido: o código tem de reordenar pelo index
      const data = Array.from({ length: n }, (_, i) => ({ index: i, embedding: Array.from({ length: RAG_EMBED_DIM }, () => i) })).reverse();
      return new Response(JSON.stringify({ data }), { status: 200 });
    });
    const textos = Array.from({ length: LOTE_EMBED_LOCAL + 3 }, (_, i) => `t${i}`);
    const v = await criarEmbedLocal(env, f as any)(textos, "documento");
    expect(f).toHaveBeenCalledTimes(2);
    expect(v.map((x) => x[0])).toEqual([...Array.from({ length: LOTE_EMBED_LOCAL }, (_, i) => i), 0, 1, 2]);
  });

  it("trecho gigante vai em pedaços e o vetor é a média normalizada (o fim do trecho não some)", async () => {
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      const input = JSON.parse(String(init.body)).input as string[];
      // pedaço do começo aponta pro eixo 0, o do fim pro eixo 1
      return new Response(JSON.stringify({ data: input.map((t, i) => ({ index: i, embedding: Array.from({ length: RAG_EMBED_DIM }, (_, d) => (d === (t.startsWith("a") ? 0 : 1) ? 1 : 0)) })) }), { status: 200 });
    });
    const longo = "a".repeat(MAX_CHARS_EMBED_LOCAL) + "b".repeat(500);
    const [v, curto] = await criarEmbedLocal(env, f as any)([longo, "a"], "documento");
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    const input = JSON.parse(String(init.body)).input as string[];
    expect(input.map((t) => t.length)).toEqual([MAX_CHARS_EMBED_LOCAL, 500, 1]);
    expect(v[0]).toBeCloseTo(Math.SQRT1_2, 6);
    expect(v[1]).toBeCloseTo(Math.SQRT1_2, 6);
    expect(curto[0]).toBe(1);
  });

  it("pergunta gigante é só cortada (uma chamada, um pedaço)", async () => {
    const f = vi.fn(async () => respostaLocal(1));
    await criarEmbedLocal(env, f as any)(["x".repeat(MAX_CHARS_EMBED_LOCAL + 500)], "pergunta");
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).input).toHaveLength(1);
  });

  it("dimensão errada ou contagem errada => lança (nunca grava vetor de outro modelo)", async () => {
    await expect(criarEmbedLocal(env, vi.fn(async () => respostaLocal(1, 768)) as any)(["a"], "documento")).rejects.toThrow("embed_local_resposta_invalida");
    await expect(criarEmbedLocal(env, vi.fn(async () => respostaLocal(1)) as any)(["a", "b"], "documento")).rejects.toThrow("embed_local_resposta_invalida");
  });

  it("HTTP de erro => embed_local_http_<status>; sem URL => embed_local_sem_url; vazio => [] sem rede", async () => {
    await expect(criarEmbedLocal(env, vi.fn(async () => new Response("caiu", { status: 503 })) as any)(["a"], "documento")).rejects.toThrow("embed_local_http_503: caiu");
    await expect(criarEmbedLocal({}, vi.fn() as any)(["a"], "documento")).rejects.toThrow("embed_local_sem_url");
    const f = vi.fn();
    expect(await criarEmbedLocal(env, f as any)([], "documento")).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });
});

describe("embedRag — o embedder da base", () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it("vai SEMPRE ao nosso (LiteLLM da Contabo), com ou sem `RAG_EMBED` — nunca a um provedor de fora", async () => {
    for (const flag of ["local", "", "vertex"]) {
      fetchMock.mockReset();
      vi.stubEnv("RAG_EMBED", flag);
      vi.stubEnv("CONTABO_LLM_URL", "http://contabo:4000");
      fetchMock.mockImplementation(async () => respostaLocal(1));
      await embedRag(["x"], "documento");
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(String(fetchMock.mock.calls[0][0])).toBe("http://contabo:4000/v1/embeddings");
    }
  });

  it("sem a URL da Contabo lança (não existe queda para outro embedder)", async () => {
    vi.stubEnv("CONTABO_LLM_URL", "");
    vi.stubEnv("RAG_EMBED_URL", "");
    await expect(embedRag(["x"], "documento")).rejects.toThrow("embed_local_sem_url");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("criarEmbedMemoria — o embedder da memória L3 e da projeção do REA", () => {
  const env = { CONTABO_LLM_URL: "http://100.0.0.1:4000/v1", CONTABO_LLM_KEY: "sk-x" };

  it("grava CRU e busca com a instrução da memória — os dois no servidor da PERGUNTA (nunca atrás de um lote)", async () => {
    const f = vi.fn(async () => respostaLocal(1));
    await criarEmbedMemoria(env, f as any)(["gosto de exemplos com futebol"], 1024);
    await criarEmbedMemoria(env, f as any)(["como ele prefere estudar?"], 1024, "pergunta");
    const corpos = (f.mock.calls as unknown as [string, RequestInit][]).map(([, init]) => JSON.parse(String(init.body)));
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe("http://100.0.0.1:4000/v1/embeddings");
    expect(corpos[0]).toEqual({ model: "zaeon-embed", input: ["gosto de exemplos com futebol"] });
    expect(corpos[1]).toEqual({ model: "zaeon-embed", input: [INSTRUCAO_MEMORIA + "como ele prefere estudar?"] });
  });

  it("dimensão que não é 1024 lança ANTES da rede (o índice do Atlas é fixo em 1024)", async () => {
    const f = vi.fn();
    await expect(criarEmbedMemoria(env, f as any)(["a"], 1536)).rejects.toThrow("embed_memoria_dim_1536");
    expect(f).not.toHaveBeenCalled();
  });

  it("corta texto longo, fatia em lotes e mantém a ordem; vetor de outra dimensão lança", async () => {
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      const input = JSON.parse(String(init.body)).input as string[];
      return new Response(JSON.stringify({ data: input.map((t, i) => ({ index: i, embedding: Array.from({ length: RAG_EMBED_DIM }, () => t.length) })).reverse() }), { status: 200 });
    });
    const textos = ["x".repeat(MAX_CHARS_EMBED_MEMORIA + 300), ...Array.from({ length: LOTE_EMBED_LOCAL }, (_, i) => "y".repeat(i + 1))];
    const v = await criarEmbedMemoria(env, f as any)(textos);
    expect(f).toHaveBeenCalledTimes(2);
    expect(v.map((x) => x[0])).toEqual([MAX_CHARS_EMBED_MEMORIA, 1, 2, 3, 4]);
    await expect(criarEmbedMemoria(env, vi.fn(async () => respostaLocal(1, 1536)) as any)(["a"])).rejects.toThrow("embed_local_resposta_invalida");
  });

  it("erro HTTP => embed_local_http_<status>; sem URL => embed_local_sem_url; vazio => [] sem rede", async () => {
    await expect(criarEmbedMemoria(env, vi.fn(async () => new Response("caiu", { status: 503 })) as any)(["a"])).rejects.toThrow("embed_local_http_503: caiu");
    await expect(criarEmbedMemoria({}, vi.fn() as any)(["a"])).rejects.toThrow("embed_local_sem_url");
    const f = vi.fn();
    expect(await criarEmbedMemoria(env, f as any)([])).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });
});
