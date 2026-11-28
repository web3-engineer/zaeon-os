/**
 * lib/quest/server.ts — registrar uma tentativa de prova de curso-TRILHA (P3). O banco e os efeitos entram por
 * parâmetro (rota passa o Prisma; teste passa falsos).
 *   - no máximo 5 tentativas por módulo, por pessoa, em 24 h corridas (a 6ª não grava nada);
 *   - aprovou → AURA quest_node ("<curso>:<no>"), idempotente;
 *   - aprovou o ÚLTIMO módulo que faltava → AURA quest_completed ("<curso>") + a credencial do curso (uma vez:
 *     só na tentativa que COMPLETA a trilha; aprovar de novo depois não repete). Os dois são idempotentes no banco,
 *     então duas abas completando ao mesmo tempo também não duplicam.
 */
import type { GrantInput } from "@/lib/aura/ledger";

export const LIMITE_TENTATIVAS = 5;
export const ERRO_LIMITE = "Você já tentou 5 vezes hoje. Revise o estudo e volte amanhã.";
const DIA_MS = 24 * 3600_000;

export type DbQuest = {
  questProva: {
    count(a: { where: Record<string, unknown> }): Promise<number>;
    create(a: { data: Record<string, unknown> }): Promise<unknown>;
    findMany(a: { where: Record<string, unknown>; select?: Record<string, boolean> }): Promise<{ noId: string }[]>;
  };
};

export type EfeitosQuest = {
  grant: (db: DbQuest, input: Omit<GrantInput, "agora">) => Promise<unknown>;
  aoConcluir: (userId: string, cursoId: string, titulo: string) => void;
};

/** os efeitos de verdade (import tardio: o teste injeta os seus sem carregar Prisma/Crossmint) */
export const efeitosReais: EfeitosQuest = {
  grant: async (db, input) => {
    const { grantAura } = await import("@/lib/aura/ledger");
    return grantAura(db as never, input);
  },
  aoConcluir: (userId, cursoId, titulo) => {
    void import("@/lib/solana/hooks").then(({ onCourseCompleted }) =>
      onCourseCompleted(userId, `quest:${cursoId}`, titulo, { source: "quest", cursoId })).catch(() => undefined);
  },
};

export type ResultadoTentativa =
  | { ok: true; aprovado: boolean; aprovados: string[]; completou: boolean }
  | { ok: false; code: "limite" };

export async function aprovadosDe(db: DbQuest, userId: string, cursoId: string): Promise<Set<string>> {
  const linhas = await db.questProva.findMany({ where: { userId, cursoId, aprovado: true }, select: { noId: true } });
  return new Set(linhas.map((l) => l.noId));
}

export async function registrarTentativa(db: DbQuest, e: {
  userId: string; cursoId: string; noId: string; titulo: string;
  resultado: { acertos: number; total: number; aprovado: boolean };
  nos: string[]; agora?: Date;
}, efeitos: EfeitosQuest = efeitosReais): Promise<ResultadoTentativa> {
  const agora = e.agora ?? new Date();
  const tentativas = await db.questProva.count({ where: { userId: e.userId, cursoId: e.cursoId, noId: e.noId, createdAt: { gte: new Date(agora.getTime() - DIA_MS) } } });
  if (tentativas >= LIMITE_TENTATIVAS) return { ok: false, code: "limite" };

  const antes = await aprovadosDe(db, e.userId, e.cursoId);
  const { acertos, total, aprovado } = e.resultado;
  await db.questProva.create({ data: { userId: e.userId, cursoId: e.cursoId, noId: e.noId, acertos, total, aprovado, createdAt: agora } });

  const depois = new Set(antes);
  if (aprovado) {
    depois.add(e.noId);
    await efeitos.grant(db, { userId: e.userId, source: "quest_node", refId: `${e.cursoId}:${e.noId}`, reason: `Trilha ${e.titulo}: módulo aprovado` });
  }
  const completo = e.nos.length > 0 && e.nos.every((n) => depois.has(n));
  const jaEstava = e.nos.length > 0 && e.nos.every((n) => antes.has(n));
  if (aprovado && completo && !jaEstava) {
    await efeitos.grant(db, { userId: e.userId, source: "quest_completed", refId: e.cursoId, reason: `Trilha ${e.titulo} concluída` });
    efeitos.aoConcluir(e.userId, e.cursoId, e.titulo);
  }
  return { ok: true, aprovado, aprovados: e.nos.filter((n) => depois.has(n)), completou: completo };
}
