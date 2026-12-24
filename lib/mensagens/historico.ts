/**
 * lib/mensagens/historico.ts — #998 (item 2): as mensagens mais antigas que as 60 que a conversa abre. PURO.
 *
 * O "cursor" diz onde a página anterior parou: a data e o id da mensagem mais antiga dela ("<ISO>_<id>"). Só a data não
 * basta: duas mensagens no mesmo milésimo fariam uma sumir. Sem id, vale "antes desta data".
 */
export const PAGINA = 60;
/** indo até uma mensagem (busca, resposta, salvas): no máximo estas por pedido — a tela pede de novo se faltar */
export const MAX_ATE = 600;
/** e estas a mais, para a mensagem não ficar colada no alto */
export const FOLGA_ATE = 20;
/** a busca olha até estas mensagens (as mais recentes) e devolve até estes achados */
export const MAX_BUSCA = 5_000;
export const MAX_ACHADOS = 500;
export const MAX_TERMO = 100;

export type Cursor = { em: Date; id: string | null };
export const cursorDe = (m: { id: string; createdAt: Date }): string => `${m.createdAt.toISOString()}_${m.id}`;

export function lerCursor(v: string | null): Cursor | null {
  const m = /^([^_]+)(?:_([a-f0-9]{24}))?$/i.exec(v ?? "");
  const em = new Date(m?.[1] ?? "");
  return m && !Number.isNaN(+em) ? { em, id: m[2] ?? null } : null;
}

/** o filtro (Prisma) de "mais antiga que o cursor" */
export const antesDo = (c: Cursor) =>
  c.id ? { OR: [{ createdAt: { lt: c.em } }, { createdAt: c.em, id: { lt: c.id } }] } : { createdAt: { lt: c.em } };

/** da mais nova para a mais velha, sem empate */
export const MAIS_NOVA_PRIMEIRO = [{ createdAt: "desc" as const }, { id: "desc" as const }];
