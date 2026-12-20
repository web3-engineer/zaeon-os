/**
 * lib/mensagens/soEmoji.ts — a mensagem que é SÓ emoji (de 1 a 3) aparece grande e sem balão, como as figurinhas (#988).
 * PURO. Conta por "grafema" (o 👍🏽 e a 🏳️‍🌈 são um emoji só, mesmo sendo vários códigos).
 */
export const MAX_EMOJIS_GRANDES = 3;

const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})/u;

/** os grafemas do texto (Intl.Segmenter onde existe; senão, por código, que basta para os emojis simples) */
function grafemas(texto: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: "grapheme" }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
  if (Seg) return [...new Seg(undefined, { granularity: "grapheme" }).segment(texto)].map((s) => s.segment);
  return [...texto];
}

/** os emojis da mensagem, se ela for SÓ emoji (até 3, espaços entre eles valem); senão, [] */
export function emojisSoltos(texto: string): string[] {
  const limpo = String(texto ?? "").trim();
  if (!limpo || limpo.length > 64) return [];
  const partes = grafemas(limpo.replace(/\s+/g, ""));
  if (!partes.length || partes.length > MAX_EMOJIS_GRANDES) return [];
  return partes.every((g) => EMOJI.test(g)) ? partes : [];
}
