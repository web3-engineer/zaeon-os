/**
 * lib/estudos/falaBoard.ts — FALAR no board compartilhado de estudos (puro): mensagem em balão + voz ao vivo.
 *   presence-estudos-<board>           (já existe: quem está aqui, cursores) + eventos "fala" e "voz"
 *   private-estudos-<board>-<userId>   a CAIXA de voz da pessoa: evento "rtc" (offer/answer/ICE pra ela)
 * Tudo passa pelo servidor (o remetente vem da sessão); a voz em si vai direto entre os navegadores (WebRTC).
 */
export const EV_FALA = "fala";
export const EV_VOZ_BOARD = "voz";
export const EV_RTC_BOARD = "rtc";
export const MAX_FALA = 1_000;
export const N_HISTORICO = 50;

const OID = "[a-f0-9]{24}";
export const caixaDoBoard = (boardId: string, userId: string) => `private-estudos-${boardId}-${userId}`;

/** a caixa de voz que alguém quer assinar: { boardId, userId } ou null */
export function lerCaixaDoBoard(canal: string): { boardId: string; userId: string } | null {
  const m = new RegExp(`^private-estudos-(${OID})-(${OID})$`, "i").exec(canal ?? "");
  return m ? { boardId: m[1], userId: m[2] } : null;
}

/** o texto da fala: sem espaço sobrando, 1..1000 letras; null = vazio/grande demais */
export function textoDaFala(v: unknown): string | null {
  const t = typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim() : "";
  return t && t.length <= MAX_FALA ? t : null;
}

export type FalaWire = { id: string; userId: string; nome: string; texto: string; em: string };
