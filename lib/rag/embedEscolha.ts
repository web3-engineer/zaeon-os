/**
 * lib/rag/embedEscolha.ts — QUAL embedder a base usa e em que COLUNA estão os vetores dele (#499). PURO e leve: o
 * store e a busca importam isto sem puxar o cliente do Vertex (lib/rag/embed).
 */
type Env = Record<string, string | undefined>;

const LIGADO = /^(1|local|on|true|sim)$/i;

/** `RAG_EMBED=local`: a base usa o embedder da Contabo (o nosso). Desligado (padrão) = Vertex, como antes. */
export function embedLocalLigado(env: Env = process.env): boolean {
  return LIGADO.test(env.RAG_EMBED?.trim() ?? "");
}

/**
 * A COLUNA dos vetores do embedder ligado. Os do Vertex ficam em `embedding` e os nossos em `embedding_local` (cada uma
 * com o seu HNSW): virar `RAG_EMBED` troca a coluna, sem apagar nada — voltar pro Vertex não custa re-embedar. Literal
 * fixo (nunca vem de fora), por isso pode ir interpolado no SQL.
 */
export function colunaVetor(env: Env = process.env): "embedding" | "embedding_local" {
  return embedLocalLigado(env) ? "embedding_local" : "embedding";
}
