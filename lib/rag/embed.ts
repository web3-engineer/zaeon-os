/**
 * lib/rag/embed.ts — embeddings da base RAG.
 *
 * DOIS EMBEDDERS, UM DE CADA VEZ (#499, dez/2026). O vetor de um trecho e o da pergunta têm que sair do MESMO
 * modelo/dimensão, e o índice é fixo em 1024:
 * - `embedVertex`: gemini-embedding-001 no Vertex, direto. Era o padrão; desde 27/11 o projeto do Google está sem
 *   faturamento e responde 403, e a base parou de indexar.
 * - `embedLocal`: o NOSSO — Qwen3-Embedding-0.6B (GGUF no llama.cpp) na Contabo, 1024 dim, atrás do LiteLLM de lá
 *   (`CONTABO_LLM_URL`). Dois servidores do mesmo arquivo (infra/zaeon-models): `zaeon-embed` pra PERGUNTA (nunca
 *   fica atrás de um lote) e `zaeon-embed-lote` pra indexar. `RAG_EMBED=local` liga.
 *
 * `embedRag` é o que a base usa (indexação, busca do turno, cache de respostas, roteador kNN). Cada embedder tem a
 * sua coluna (lib/rag/embedEscolha): ligar o nosso exige re-embedar (scripts/rag-reembed.ts põe os documentos na
 * fila); enquanto isso o trecho sem vetor no nosso só é achado por palavra. A memória L3 (1536 dim) continua no `embedGemini` — fora desta troca.
 */
import { vertexCredentials, geminiTextLocation, vertexHost } from "@/lib/ai/vertex-credentials";
import { vertexAccessToken } from "@/lib/ai/contextCache";
import { colunaVetor, embedLocalLigado } from "./embedEscolha";

export { colunaVetor, embedLocalLigado };

export const RAG_EMBED_MODEL = "gemini-embedding-001";
export const RAG_EMBED_DIM = 1024;
/** Instâncias por chamada `:predict`. */
export const LOTE_EMBED = 16;

/** Prazo de cada chamada `:predict`. */
const PRAZO_HTTP_MS = 30_000;

export type EmbedRag = (textos: string[], tipo: "documento" | "pergunta") => Promise<number[][]>;

export const embedVertex: EmbedRag = (textos, tipo) =>
  embedGemini(textos, { dim: RAG_EMBED_DIM, taskType: tipo === "pergunta" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT" });

// ───────────────────────────── o nosso (Contabo) ─────────────────────────────

/**
 * O Qwen3-Embedding é treinado com INSTRUÇÃO do lado da pergunta (o trecho vai cru). Sem ela a pergunta e o
 * trecho ficam mais longe do que deveriam. A instrução é em inglês de propósito: é a forma do treino.
 */
export const INSTRUCAO_PERGUNTA = "Instruct: Given a student's question, retrieve passages from their study documents that answer it\nQuery: ";

/**
 * O teto de CPU da Contabo é ~60–90 tokens/s por servidor (medido 08/12). Por isso o lote local é PEQUENO (4 trechos
 * de até ~1.500 tokens ≈ 1–2 min) e o prazo do documento é largo; a pergunta é curta e tem prazo curto.
 */
export const LOTE_EMBED_LOCAL = 4;
// Alinhado com quem espera o vetor da pergunta (busca 3 s, roteador kNN 2,5 s): passou disso, a busca já seguiu só
// por palavra — o pedido é cancelado em vez de ocupar a vaga do servidor de perguntas à toa.
const PRAZO_LOCAL_PERGUNTA_MS = 3_000;
const PRAZO_LOCAL_DOCUMENTO_MS = 300_000;
/**
 * O servidor de lote aceita até 8192 tokens por texto (o embedding precisa do texto inteiro num micro-lote). ~24 mil
 * caracteres ficam abaixo disso em português; um trecho maior (uma tabela que o corte não parte) vai em pedaços.
 */
export const MAX_CHARS_EMBED_LOCAL = 24_000;

/** A base do LiteLLM da Contabo, sem barra final e sem `/v1` (a env pode vir dos dois jeitos). */
function baseLocal(env: Record<string, string | undefined>): string {
  const url = (env.RAG_EMBED_URL || env.CONTABO_LLM_URL || "").trim();
  if (!url) throw new Error("embed_local_sem_url");
  return url.replace(/\/+$/, "").replace(/\/v1(\/.*)?$/, "");
}

/** O nosso embedder: `/v1/embeddings` (formato OpenAI) no LiteLLM da Contabo. Lotes de LOTE_EMBED_LOCAL; erro lança. */
export function criarEmbedLocal(env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch): EmbedRag {
  return async (textos, tipo) => {
    if (textos.length === 0) return [];
    const url = `${baseLocal(env)}/v1/embeddings`;
    const pergunta = tipo === "pergunta";
    const modelo = pergunta
      ? env.RAG_EMBED_MODELO_PERGUNTA?.trim() || "zaeon-embed"
      : env.RAG_EMBED_MODELO_LOTE?.trim() || "zaeon-embed-lote";
    const chave = (env.RAG_EMBED_KEY || env.CONTABO_LLM_KEY || "").trim();
    // Pergunta: corta no limite (é curta). Documento: trecho maior que o limite (tabela que o corte não parte) vira
    // PEDAÇOS embedados à parte e o vetor do trecho é a média normalizada deles — o fim do trecho não some da busca.
    const pedacos: string[] = [];
    const dono: number[] = [];
    textos.forEach((t, i) => {
      const txt = String(t ?? "");
      if (pergunta) { pedacos.push(INSTRUCAO_PERGUNTA + txt.slice(0, MAX_CHARS_EMBED_LOCAL)); dono.push(i); return; }
      for (let k = 0; k < Math.max(1, txt.length); k += MAX_CHARS_EMBED_LOCAL) { pedacos.push(txt.slice(k, k + MAX_CHARS_EMBED_LOCAL)); dono.push(i); }
    });
    const vetPedacos: number[][] = [];
    for (let i = 0; i < pedacos.length; i += LOTE_EMBED_LOCAL) {
      const lote = pedacos.slice(i, i + LOTE_EMBED_LOCAL);
      const res = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(chave ? { Authorization: `Bearer ${chave}` } : {}) },
        body: JSON.stringify({ model: modelo, input: lote }),
        signal: AbortSignal.timeout(pergunta ? PRAZO_LOCAL_PERGUNTA_MS : PRAZO_LOCAL_DOCUMENTO_MS),
      });
      if (!res.ok) {
        const corpo = await res.text().catch(() => "");
        throw new Error(`embed_local_http_${res.status}${corpo ? `: ${corpo.slice(0, 200)}` : ""}`);
      }
      const json = (await res.json()) as { data?: { index?: number; embedding?: number[] }[] };
      // o formato OpenAI traz `index`; ordenar por ele protege contra servidor que devolve fora de ordem
      const dados = [...(json.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      const vetores = dados.map((d) => d.embedding);
      if (vetores.length !== lote.length || vetores.some((v) => !Array.isArray(v) || v.length !== RAG_EMBED_DIM)) {
        throw new Error("embed_local_resposta_invalida");
      }
      vetPedacos.push(...(vetores as number[][]));
    }
    const out: number[][] = textos.map(() => []);
    const somas = textos.map(() => new Array<number>(RAG_EMBED_DIM).fill(0));
    const qtd = textos.map(() => 0);
    vetPedacos.forEach((v, j) => { const i = dono[j]; qtd[i]++; for (let d = 0; d < RAG_EMBED_DIM; d++) somas[i][d] += v[d]; });
    textos.forEach((_, i) => {
      if (qtd[i] === 1) { out[i] = vetPedacos[dono.indexOf(i)]; return; }
      const norma = Math.hypot(...somas[i]) || 1;
      out[i] = somas[i].map((x) => x / norma);
    });
    return out;
  };
}

export const embedLocal: EmbedRag = (textos, tipo) => criarEmbedLocal()(textos, tipo);

/** O embedder da base: o nosso com `RAG_EMBED=local`, senão o Vertex. Decidido a cada chamada (env de runtime). */
export const embedRag: EmbedRag = (textos, tipo) => (embedLocalLigado() ? embedLocal(textos, tipo) : embedVertex(textos, tipo));

/**
 * O vetor da PERGUNTA do turno, COMPARTILHADO (out/2026): o RAG da turma (lib/rag/turno) e o cache de respostas
 * (lib/rag/cacheRespostas) precisam do mesmo vetor — uma chamada ao Vertex só. Memo por texto por 60 s (a mesma
 * promessa serve os dois, mesmo pedidos ao mesmo tempo); falhou → sai do memo (a próxima tenta de novo).
 */
const memoPergunta = new Map<string, { em: number; p: Promise<number[]> }>();
export function embedPerguntaCompartilhado(texto: string, embed: EmbedRag = embedRag, agora: () => number = Date.now): Promise<number[]> {
  const t = agora();
  for (const [k, v] of memoPergunta) if (t - v.em > 60_000) memoPergunta.delete(k);
  // a chave leva o embedder: virar `RAG_EMBED` não pode devolver um vetor do OUTRO modelo guardado no memo
  const chave = `${embed === embedRag && embedLocalLigado() ? "local" : embed === embedRag ? "vertex" : "outro"}:${texto}`;
  const achado = memoPergunta.get(chave);
  if (achado) return achado.p;
  const p = embed([texto], "pergunta").then((vs) => { if (!vs[0]) throw new Error("embed_vazio"); return vs[0]; });
  p.catch(() => memoPergunta.delete(chave));
  memoPergunta.set(chave, { em: t, p });
  if (memoPergunta.size > 300) memoPergunta.delete(memoPergunta.keys().next().value as string);
  return p;
}
/** o embedRag com a PERGUNTA vindo do memo compartilhado (o que o RAG do turno usa) */
export const embedRagCompartilhado: EmbedRag = (textos, tipo) =>
  tipo === "pergunta" && textos.length === 1 ? embedPerguntaCompartilhado(textos[0]!).then((v) => [v]) : embedRag(textos, tipo);

/**
 * gemini-embedding-001 no Vertex com a dimensão pedida. Também serve a memória L3 (1536, sem task_type:
 * o mesmo vetor serve pra gravar e pra buscar). Lotes de LOTE_EMBED; erro HTTP/timeout lança.
 */
export async function embedGemini(textos: string[], o: { dim: number; taskType?: "RETRIEVAL_QUERY" | "RETRIEVAL_DOCUMENT" }): Promise<number[][]> {
  if (textos.length === 0) return [];
  const { project, client_email, private_key } = vertexCredentials();
  const loc = geminiTextLocation();
  const token = await vertexAccessToken(client_email, private_key);
  if (!token) throw new Error("embed_sem_token");
  const url = `https://${vertexHost(loc)}/v1/projects/${project}/locations/${loc}/publishers/google/models/${RAG_EMBED_MODEL}:predict`;

  const out: number[][] = [];
  for (let i = 0; i < textos.length; i += LOTE_EMBED) {
    const lote = textos.slice(i, i + LOTE_EMBED);
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      // autoTruncate: uma tabela inteira (que o corte não parte) pode passar do limite de entrada — Vertex trunca em vez de falhar.
      body: JSON.stringify({
        instances: lote.map((content) => (o.taskType ? { content, task_type: o.taskType } : { content })),
        parameters: { outputDimensionality: o.dim, autoTruncate: true },
      }),
      // Sem prazo, um Vertex pendurado travaria o worker; abort vira erro lançado e a fila repete.
      signal: AbortSignal.timeout(PRAZO_HTTP_MS),
    });
    if (!res.ok) {
      const corpo = await res.text().catch(() => "");
      throw new Error(`embed_http_${res.status}${corpo ? `: ${corpo.slice(0, 200)}` : ""}`);
    }
    const json = (await res.json()) as { predictions?: { embeddings?: { values?: number[] } }[] };
    const vetores = (json.predictions ?? []).map((p) => p.embeddings?.values);
    if (vetores.length !== lote.length || vetores.some((v) => !Array.isArray(v))) throw new Error("embed_resposta_invalida");
    out.push(...(vetores as number[][]));
  }
  return out;
}
