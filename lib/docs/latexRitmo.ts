/**
 * lib/docs/latexRitmo.ts — quantas compilações uma pessoa dispara por minuto na rota do PDF.
 * Conta na memória do processo: serve para segurar o dedo nervoso e o laço de um script, não é cota.
 * O teto de verdade é do serviço (duas compilações por vez, tempo contado).
 */
export const POR_MINUTO = 8, JANELA_MS = 60_000;
const vistos = new Map<string, number[]>();

export function podeCompilarAgora(userId: string, agora = Date.now(), mapa: Map<string, number[]> = vistos): boolean {
  const recentes = (mapa.get(userId) ?? []).filter((t) => agora - t < JANELA_MS);
  if (recentes.length >= POR_MINUTO) { mapa.set(userId, recentes); return false; }
  recentes.push(agora); mapa.set(userId, recentes);
  if (mapa.size > 5000) for (const [k, v] of mapa) if (!v.some((t) => agora - t < JANELA_MS)) mapa.delete(k);
  return true;
}
