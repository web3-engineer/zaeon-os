/**
 * lib/mercado/preco.ts — o DINHEIRO do marketplace na devnet (PURO). Decisão do dono (28/11/2026): o curso custa de
 * US$ 5 a US$ 20, pago em SOL pela cotação do momento (travada 10 min no checkout); 90% vão pro autor e 10% pra Zaeon,
 * as duas transferências na MESMA transação (dá pra ver no explorer).
 */
export const PRECO_MIN_USD = 5;
export const PRECO_MAX_USD = 20;
export const PRAZO_CHECKOUT_MS = 10 * 60_000;
export const FATIA_AUTOR = 0.9;
const LAMPORTS = 1_000_000_000;

export const precoValido = (usd: unknown): usd is number =>
  typeof usd === "number" && Number.isFinite(usd) && usd >= PRECO_MIN_USD && usd <= PRECO_MAX_USD;

/** US$ → lamports na cotação (SOL em US$), arredondando PRA CIMA (o autor nunca recebe a menos) */
export function usdEmLamports(usd: number, solUsd: number): bigint {
  if (!(usd > 0) || !(solUsd > 0)) throw new Error("valor ou cotação inválida");
  return BigInt(Math.ceil((usd * LAMPORTS) / solUsd - 1e-6));
}

/** 90% (pra baixo) pro autor; o resto pra Zaeon — a soma é sempre o total */
export function dividir(total: bigint): { autor: bigint; zaeon: bigint } {
  const autor = (total * 9n) / 10n;
  return { autor, zaeon: total - autor };
}

/** cotação que pode travar um preço: ao vivo, ou do cache com até 5 min (o CoinGecko caiu há pouco); mais velha → null */
export const IDADE_MAX_COTACAO_MS = 5 * 60_000;
export function cotacaoUsavel(c: { solUsd: number; em: number; fonte: string } | null, agora = Date.now()): { solUsd: number } | null {
  if (!c || !(c.solUsd > 0)) return null;
  if (c.fonte !== "coingecko" && agora - c.em > IDADE_MAX_COTACAO_MS) return null;
  return { solUsd: c.solUsd };
}

export const memoDaCompra = (id: string): string => `zaeon:compra:${id}`;
