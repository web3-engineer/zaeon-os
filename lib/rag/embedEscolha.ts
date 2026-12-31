/**
 * lib/rag/embedEscolha.ts — em que COLUNA estão os vetores da base (#499). PURO e leve: o store e a busca importam
 * isto sem puxar o embedder (lib/rag/embed).
 *
 * Só existe UM embedder (dez/2026): o nosso Qwen3 da Contabo. `RAG_EMBED` não decide mais nada — as duas funções
 * ficaram para quem já as chamava e devolvem sempre o mesmo. A coluna `embedding` (vetores do Vertex, de antes)
 * continua no banco, parada: nada lê nem grava nela.
 */
type Env = Record<string, string | undefined>;

/** Sempre `true`: a base usa o embedder da casa. */
export function embedLocalLigado(_env: Env = process.env): boolean {
  return true;
}

/** A coluna dos vetores da base. Literal fixo (nunca vem de fora), por isso pode ir interpolado no SQL. */
export function colunaVetor(_env: Env = process.env): "embedding" | "embedding_local" {
  return "embedding_local";
}
