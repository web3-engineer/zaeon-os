/**
 * lib/ai/preco.ts — tabela de preço por modelo (USD por milhão de tokens).
 *
 * ESTIMATIVA — editar aqui; não é fatura. Fonte única do `estimatedCostUsd` do TokenLedger (C5).
 * `cached` é cobrado pelo preço de leitura de cache — somar cache como token cheio inflaria o custo justamente
 * quando o cache está funcionando. Só há dois tipos de linha: o Claude (pago por token) e os nossos modelos (0).
 * Os preços dos provedores antigos (Gemini, Hugging Face, pool de terceiros) saíram em dez/2026; o custo das linhas
 * antigas do ledger já está gravado nelas.
 */
import type { Usage } from "@/lib/llm/usage";

export type Preco = { prompt: number; completion: number; cached: number };

export const USD_POR_MILHAO: Record<string, Preco> = {
  // Claude (Anthropic), pelo gateway — a tabela casa por prefixo ("claude-sonnet" serve "claude-sonnet-5-5").
  // Preço de lista por milhão de tokens, conferido 2026-12; leitura de cache = 5% (opus/sonnet) do preço de entrada.
  "claude-haiku":          { prompt: 0.10, completion: 0.50, cached: 0.01 },   // cache do haiku: provisório (10%)
  "claude-sonnet":         { prompt: 2.00, completion: 10.00, cached: 0.10 },
  "claude-opus":           { prompt: 4.00, completion: 20.00, cached: 0.20 },
  "zaeon-claude":          { prompt: 2.00, completion: 10.00, cached: 0.10 },  // grupo do Octa = sonnet
  // Os NOSSOS modelos (Contabo), pelo gateway: sem cobrança por token. Casa por prefixo ("zaeon-local-lfm2", "zaeon-pool-lite").
  "zaeon-local":           { prompt: 0, completion: 0, cached: 0 },
  "zaeon-pool":            { prompt: 0, completion: 0, cached: 0 },
};

/** Modelo desconhecido → preço do Claude padrão (conservador) e marca para o admin saber. */
export const PRECO_DESCONHECIDO: Preco = USD_POR_MILHAO["claude-sonnet"];

export function precoDe(modelOriginal: string): { preco: Preco; conhecido: boolean } {
  // o provedor pode devolver o id com maiúsculas ou com prefixo ("anthropic/Claude-…"); a tabela é minúscula
  const model = String(modelOriginal ?? "").toLowerCase();
  // Exato primeiro; senão a chave MAIS LONGA que casa (a mais específica vence).
  const semPrefixo = model.replace(/^.*\//, "");   // "anthropic/claude-opus-5-5" → "claude-opus-5-5"
  const casa = (m: string) => [model, semPrefixo].some((x) => x === m || x.startsWith(m + "-"));
  const k = Object.keys(USD_POR_MILHAO).filter(casa).sort((x, y) => (model === y ? 1 : 0) - (model === x ? 1 : 0) || y.length - x.length)[0];
  return k ? { preco: USD_POR_MILHAO[k], conhecido: true } : { preco: PRECO_DESCONHECIDO, conhecido: false };
}

/** PURO. prompt, completion e cached cada um pelo seu preço. */
export function custoEstimadoUsd(model: string, u: Pick<Usage, "promptTokens" | "completionTokens" | "cachedTokens">): number {
  const { preco } = precoDe(model);
  const usd = (u.promptTokens * preco.prompt + u.completionTokens * preco.completion + u.cachedTokens * preco.cached) / 1_000_000;
  return Math.round(usd * 1e8) / 1e8;
}

/** Alvo que não cobra por token: a Contabo (nossa). */
const ALVOS_GRATIS = new Set(["contabo"]);
/** Custo pelo ALVO que serviu: Contabo = 0; anthropic ou null = tabela por modelo. */
export function custoDoAlvoUsd(model: string, u: Pick<Usage, "promptTokens" | "completionTokens" | "cachedTokens">, alvo?: string | null): number {
  return alvo && ALVOS_GRATIS.has(alvo) ? 0 : custoEstimadoUsd(model, u);
}
