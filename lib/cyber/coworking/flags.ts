/**
 * Cyberespaço — as CHAVES do coworking vivo (PURO, serve no cliente e no servidor).
 *
 * Uma variável de build só, `NEXT_PUBLIC_COWORKING`, com a lista das fatias ligadas, separadas por vírgula:
 *   NEXT_PUBLIC_COWORKING=juntos,voz,skins
 * Vazia (o padrão) = tudo desligado. Cada fatia confere a SUA palavra, então ligar uma não liga as outras.
 *
 * Por que uma lista e não sete variáveis: o bloco `script:` do deploy.yml está a poucos bytes do teto que o GitHub
 * aceita (lib/agent/agenteCompose.test.ts confere) — um nome cabe, sete não.
 *
 * Plano: docs/superpowers/plans/2026-12-24-coworking-vivo.md
 */
export const FATIAS_COWORKING = ["juntos", "voz", "skins", "telas", "tablet", "zaeon", "conselho", "vivo", "bordo"] as const;
export type FatiaCoworking = (typeof FATIAS_COWORKING)[number];

const ehFatia = (s: string): s is FatiaCoworking => (FATIAS_COWORKING as readonly string[]).includes(s);

/** as fatias ligadas numa lista crua ("voz, skins"): ignora espaço, caixa, repetida e palavra que não existe */
export function fatiasDe(valor: string | null | undefined): FatiaCoworking[] {
  const vistas = new Set<FatiaCoworking>();
  for (const parte of String(valor ?? "").split(",")) { const p = parte.trim().toLowerCase(); if (ehFatia(p)) vistas.add(p); }
  return FATIAS_COWORKING.filter((f) => vistas.has(f));
}

/** a fatia está ligada neste build? (o `process.env.NEXT_PUBLIC_COWORKING` literal é o que o Next fixa no bundle) */
export function fatiaLigada(fatia: FatiaCoworking, valor: string | null | undefined = process.env.NEXT_PUBLIC_COWORKING): boolean {
  return fatiasDe(valor).includes(fatia);
}
