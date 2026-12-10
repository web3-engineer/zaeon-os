/**
 * as sugestões de cada pessoa ficam 24 h na memória do processo (o modelo não é chamado a cada vez que o cartão abre).
 * Teto de 500 pessoas: passou, sai a mais antiga.
 */
import type { Sugestao } from "./sugestoes";

const DIA_MS = 24 * 3600_000, TETO = 500;
const cache = new Map<string, { em: number; lista: Sugestao[] }>();

export function sugestoesGuardadas(userId: string, agora = Date.now()): Sugestao[] | null {
  const c = cache.get(userId);
  if (!c) return null;
  if (agora - c.em > DIA_MS) { cache.delete(userId); return null; }
  return c.lista;
}

export function guardarSugestoes(userId: string, lista: Sugestao[], agora = Date.now()): void {
  cache.delete(userId);
  cache.set(userId, { em: agora, lista });
  while (cache.size > TETO) cache.delete(cache.keys().next().value!);
}

/** só pros testes */
export function limparCacheSugestoes(): void { cache.clear(); }
