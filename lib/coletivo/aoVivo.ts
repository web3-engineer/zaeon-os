/**
 * lib/coletivo/aoVivo.ts — os canais AO VIVO da sala (Pusher), puros: nomes, leitura e validação.
 *   presence-coletivo-<salaId>          quem está na sala agora + evento "voz" (quem está no áudio / microfone aberto)
 *   private-coletivo-<salaId>-<userId>  a CAIXA de voz da pessoa: evento "rtc" (offer/answer/ICE que chegam pra ela)
 *   private-canal-<canalId>             a conversa da turma (lib/canal) — os balões de fala saem dela
 * Sem eventos de cliente: tudo passa pelo servidor (o remetente vem da sessão).
 */
export const EV_VOZ = "voz";
export const EV_RTC = "rtc";
export const MAX_SINAL_BYTES = 9_000;   // o Pusher aceita 10 KB por evento
export const MAX_ITENS_SINAL = 40;

const OID = "[a-f0-9]{24}";
export const presencaDaSala = (salaId: string) => `presence-coletivo-${salaId}`;
export const caixaDeVoz = (salaId: string, userId: string) => `private-coletivo-${salaId}-${userId}`;

export type CanalAoVivo =
  | { tipo: "presenca"; salaId: string }
  | { tipo: "caixa"; salaId: string; userId: string }
  | { tipo: "turma"; canalId: string };

/** qual canal a pessoa quer assinar (null = não é da sala) */
export function lerCanalAoVivo(nome: string): CanalAoVivo | null {
  let m = new RegExp(`^presence-coletivo-(${OID})$`, "i").exec(nome);
  if (m) return { tipo: "presenca", salaId: m[1] };
  m = new RegExp(`^private-coletivo-(${OID})-(${OID})$`, "i").exec(nome);
  if (m) return { tipo: "caixa", salaId: m[1], userId: m[2] };
  m = new RegExp(`^private-canal-(${OID})$`, "i").exec(nome);
  if (m) return { tipo: "turma", canalId: m[1] };
  return null;
}

/**
 * Pode assinar? Presença: participante da sala. Caixa: SÓ a própria (ninguém escuta a negociação dos outros).
 * Turma: só o canal DESTA sala (os outros canais seguem no /api/canal/pusher-auth).
 */
export function podeAssinar(c: CanalAoVivo, e: { salaId: string; canalId: string; userId: string; participa: boolean }): boolean {
  if (!e.participa) return false;
  if (c.tipo === "presenca") return c.salaId === e.salaId;
  if (c.tipo === "caixa") return c.salaId === e.salaId && c.userId === e.userId;
  return c.canalId === e.canalId;
}

/** o corpo do POST /sinal: pra quem e os pedaços da negociação (offer/answer/ICE). null = inválido ou grande demais */
export function lerSinal(body: unknown): { to: string; data: unknown[] } | null {
  const b = body as { to?: unknown; data?: unknown };
  if (typeof b?.to !== "string" || !new RegExp(`^${OID}$`, "i").test(b.to)) return null;
  if (!Array.isArray(b.data) || !b.data.length || b.data.length > MAX_ITENS_SINAL) return null;
  if (!b.data.every((d) => d && typeof d === "object" && ("d" in (d as object) || "c" in (d as object)))) return null;
  if (JSON.stringify(b.data).length > MAX_SINAL_BYTES) return null;
  return { to: b.to, data: b.data };
}
