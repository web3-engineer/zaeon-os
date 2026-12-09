import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/ai/vertex-credentials", async (orig) => ({
  ...(await orig<typeof import("@/lib/ai/vertex-credentials")>()),
  vertexCredentials: () => ({ project: "proj-x", client_email: "sa@x", private_key: "k", location: "us-central1" }),
  geminiTextLocation: () => "global",
}));
vi.mock("@/lib/ai/contextCache", () => ({ vertexAccessToken: vi.fn(async () => "tok-123") }));

import { embedGemini, embedVertex, LOTE_EMBED, RAG_EMBED_DIM, RAG_EMBED_MODEL } from "./embed";

const vetor = () => Array.from({ length: RAG_EMBED_DIM }, () => 0.5);
const resposta = (n: number) => new Response(JSON.stringify({ predictions: Array.from({ length: n }, () => ({ embeddings: { values: vetor() } })) }), { status: 200 });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("embedVertex", () => {
  it("constantes", () => {
    expect(RAG_EMBED_MODEL).toBe("gemini-embedding-001");
    expect(RAG_EMBED_DIM).toBe(1024);
    expect(LOTE_EMBED).toBe(16);
  });

  it("20 textos => 2 chamadas (16 + 4), corpo e URL do Vertex direto", async () => {
    fetchMock.mockImplementation(async (_u: string, init: any) => resposta(JSON.parse(init.body).instances.length));
    const textos = Array.from({ length: 20 }, (_, i) => `texto ${i}`);
    const out = await embedVertex(textos, "documento");
    expect(out).toHaveLength(20);
    expect(out[0]).toHaveLength(1024);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://aiplatform.googleapis.com/v1/projects/proj-x/locations/global/publishers/google/models/gemini-embedding-001:predict");
    expect(url).toContain("gemini-embedding-001:predict");
    expect(url).not.toContain("zaeon-local");
    expect(url).not.toContain("generativelanguage");
    expect(init.headers.Authorization).toBe("Bearer tok-123");
    const corpo = JSON.parse(init.body);
    expect(corpo.instances).toHaveLength(16);
    expect(corpo.instances[0]).toEqual({ content: "texto 0", task_type: "RETRIEVAL_DOCUMENT" });
    expect(corpo.parameters).toEqual({ outputDimensionality: 1024, autoTruncate: true });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).instances).toHaveLength(4);
  });

  it("devolve os vetores na ordem da entrada (entre lotes)", async () => {
    fetchMock.mockImplementation(async (_u: string, init: any) => {
      const inst = JSON.parse(init.body).instances as { content: string }[];
      return new Response(JSON.stringify({ predictions: inst.map((i) => ({ embeddings: { values: [Number(i.content)] } })) }), { status: 200 });
    });
    const textos = Array.from({ length: 20 }, (_, i) => String(i));
    const out = await embedVertex(textos, "documento");
    expect(out.map((v) => v[0])).toEqual(textos.map(Number));
  });

  it('tipo "pergunta" => RETRIEVAL_QUERY', async () => {
    fetchMock.mockResolvedValue(resposta(1));
    await embedVertex(["o que é X?"], "pergunta");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).instances[0].task_type).toBe("RETRIEVAL_QUERY");
  });

  it("HTTP 429 => rejeita com embed_http_429 e o início do corpo (máx. 200 chars)", async () => {
    fetchMock.mockResolvedValue(new Response("quota excedida " + "x".repeat(500), { status: 429 }));
    const erro = (await embedVertex(["a"], "documento").catch((e) => e)) as Error;
    expect(erro.message.startsWith("embed_http_429")).toBe(true);
    expect(erro.message).toContain("quota excedida");
    expect(erro.message.length).toBeLessThanOrEqual("embed_http_429: ".length + 200);
  });

  it("cada chamada leva AbortSignal com prazo", async () => {
    fetchMock.mockResolvedValue(resposta(1));
    await embedVertex(["a"], "documento");
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it("contagem de vetores diferente do lote => lança", async () => {
    fetchMock.mockResolvedValue(resposta(1));
    await expect(embedVertex(["a", "b"], "documento")).rejects.toThrow();
  });

  it("lista vazia => [] sem chamar a rede", async () => {
    expect(await embedVertex([], "documento")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("embedGemini (memória L3)", () => {
  it("dimensão pedida e SEM task_type quando não vem", async () => {
    fetchMock.mockImplementation(async (_u: string, init: any) =>
      new Response(JSON.stringify({ predictions: JSON.parse(init.body).instances.map(() => ({ embeddings: { values: Array(1536).fill(0.1) } })) }), { status: 200 }));
    const out = await embedGemini(["a", "b"], { dim: 1536 });
    expect(out).toHaveLength(2);
    expect(out[0]).toHaveLength(1536);
    const corpo = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(corpo.instances).toEqual([{ content: "a" }, { content: "b" }]);
    expect(corpo.parameters).toEqual({ outputDimensionality: 1536, autoTruncate: true });
  });
});

// ───────────────────────────── o nosso (Contabo) — #499 ─────────────────────────────
import { criarEmbedLocal, embedLocalLigado, embedRag, LOTE_EMBED_LOCAL, MAX_CHARS_EMBED_LOCAL } from "./embed";

const respostaLocal = (n: number, dim = RAG_EMBED_DIM) =>
  new Response(JSON.stringify({ data: Array.from({ length: n }, (_, i) => ({ index: i, embedding: Array.from({ length: dim }, () => i) })) }), { status: 200 });

describe("embedLocal (Qwen3 na Contabo)", () => {
  const env = { CONTABO_LLM_URL: "http://100.0.0.1:4000/", CONTABO_LLM_KEY: "sk-x" };

  it("RAG_EMBED=local liga; vazio/outro valor = Vertex", () => {
    expect(embedLocalLigado({ RAG_EMBED: "local" })).toBe(true);
    expect(embedLocalLigado({ RAG_EMBED: "1" })).toBe(true);
    expect(embedLocalLigado({})).toBe(false);
    expect(embedLocalLigado({ RAG_EMBED: "vertex" })).toBe(false);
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

describe("embedRag — qual embedder a base usa", () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it("RAG_EMBED=local → o nosso (LiteLLM da Contabo), nunca o Vertex", async () => {
    vi.stubEnv("RAG_EMBED", "local");
    vi.stubEnv("CONTABO_LLM_URL", "http://contabo:4000");
    fetchMock.mockImplementation(async () => respostaLocal(1));
    await embedRag(["x"], "documento");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe("http://contabo:4000/v1/embeddings");
  });

  it("sem a flag → Vertex (:predict), nunca a Contabo", async () => {
    vi.stubEnv("RAG_EMBED", "");
    vi.stubEnv("CONTABO_LLM_URL", "http://contabo:4000");
    fetchMock.mockImplementation(async () => resposta(1));
    await embedRag(["x"], "documento");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain(":predict");
  });
});
