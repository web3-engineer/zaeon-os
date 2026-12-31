/**
 * lib/mensagens/presenca.ts — "online" e "visto por último" das Mensagens (#963 PR 2, item 10).
 *
 * Como sabe: toda tela do Laboratório pergunta o selo das Mensagens (GET /api/mensagens?resumo=2) a cada minuto, e a
 * tela das Mensagens pergunta a lista a cada 20 s. Cada pergunta é uma "batida": guarda `User.vistoEm` (no máximo uma
 * escrita por minuto por pessoa). Visto há menos de 3 minutos = online. Sem presença do Pusher, que só sabe quem está
 * com AQUELA conversa aberta.
 *
 * #1026 (item 9): só conta quem está mesmo na tela (lib/mensagens/estouAqui). Ao sair, a tela avisa (`User.saiuEm`) e o
 * "online" acaba em SAIDA_MS: é o tempo de outra aba ou outro aparelho em uso dar a sua batida, que apaga o aviso.
 *
 * Quem vê: só quem tem conversa privada com a pessoa (o outro lado do dmCom), na lista e no topo da conversa.
 */

export const BATIDA_MS = 60_000;
export const ONLINE_MS = 3 * 60_000;
/** pouco mais que o intervalo das batidas: com outra aba ou aparelho em uso, a pessoa não pisca para "offline" */
export const SAIDA_MS = 75_000;

/** relógio do aparelho atrasado em relação ao servidor: até isto "no futuro" ainda conta (mais que isso é data ruim) */
const FOLGA_RELOGIO_MS = 60_000;

/** visto há menos de ONLINE_MS, e não avisou que saiu (`saiuEm`) há mais de SAIDA_MS */
export function estaOnline(vistoEm: string | null | undefined, agora: number = Date.now(), saiuEm?: string | null): boolean {
  if (!vistoEm) return false;
  const t = Date.parse(vistoEm);
  if (!Number.isFinite(t)) return false;
  const passou = agora - t;
  if (saiuEm && agora - Date.parse(saiuEm) >= SAIDA_MS) return false;
  return passou > -FOLGA_RELOGIO_MS && passou < ONLINE_MS;
}

const hhmm = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const mesmoDia = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "visto hoje às 14:05" | "visto ontem às 09:12" | "visto em 03/12" ; null = nunca visto (ou data ruim). #968 PR 2: sem o
 * "por último" — no topo da conversa no celular o texto saía cortado ("visto por últim…") */
export function textoVisto(vistoEm: string | null | undefined, agora: Date = new Date()): string | null {
  if (!vistoEm) return null;
  const d = new Date(vistoEm);
  if (!Number.isFinite(d.getTime())) return null;
  if (mesmoDia(d, agora)) return `visto hoje às ${hhmm(d)}`;
  const ontem = new Date(agora); ontem.setDate(agora.getDate() - 1);
  if (mesmoDia(d, ontem)) return `visto ontem às ${hhmm(d)}`;
  return `visto em ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`;
}

/** o pedaço do Prisma que a presença usa (injetável nos testes) */
export type PresencaDb = {
  user: {
    updateMany(a: { where: unknown; data: { vistoEm: Date; saiuEm: null } | { saiuEm: Date } }): Promise<unknown>;
    findMany(a: { where: { id: { in: string[] } }; select: { id: true; vistoEm: true; saiuEm: true } }): Promise<{ id: string; vistoEm: Date | null; saiuEm?: Date | null }[]>;
  };
};

/**
 * A batida: grava `vistoEm = agora` só se a última tem mais de BATIDA_MS (uma escrita por minuto, mesmo com várias
 * abas). No Mongo, `vistoEm: null` não pega o campo AUSENTE das contas antigas — por isso o `isSet: false`.
 * #1026: se há um aviso de saída, grava já (a pessoa voltou, ou está em outra aba) e apaga o aviso.
 * Nunca derruba a rota.
 */
export async function baterPresenca(db: PresencaDb, userId: string, agora: Date = new Date()): Promise<void> {
  try {
    await db.user.updateMany({
      where: { id: userId, OR: [{ vistoEm: null }, { vistoEm: { isSet: false } }, { vistoEm: { lt: new Date(agora.getTime() - BATIDA_MS) } }, { saiuEm: { gt: new Date(0) } }] },
      data: { vistoEm: agora, saiuEm: null },
    });
  } catch { /* presença é enfeite: sem ela, a lista continua */ }
}

/** #1026: a tela avisou que a pessoa saiu (o "visto por último" continua o da última batida) */
export async function marcarSaida(db: PresencaDb, userId: string, agora: Date = new Date()): Promise<void> {
  try { await db.user.updateMany({ where: { id: userId }, data: { saiuEm: agora } }); } catch { /* sem isto, o "online" acaba em 3 minutos */ }
}

export type Visto = { vistoEm: string | null; saiuEm: string | null };
/** o `vistoEm` e o `saiuEm` (ISO) de cada pessoa, em lote */
export async function vistosDe(db: PresencaDb, ids: readonly string[]): Promise<Map<string, Visto>> {
  const unicos = [...new Set(ids.filter(Boolean))];
  if (!unicos.length) return new Map();
  try {
    const rows = await db.user.findMany({ where: { id: { in: unicos } }, select: { id: true, vistoEm: true, saiuEm: true } });
    const iso = (d?: Date | null) => (d ? new Date(d).toISOString() : null);
    return new Map(rows.map((r) => [r.id, { vistoEm: iso(r.vistoEm), saiuEm: iso(r.saiuEm) }]));
  } catch { return new Map(); }
}
