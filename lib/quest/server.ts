/**
 * lib/quest/server.ts — registrar uma tentativa de prova de curso-TRILHA (P3). O banco e os efeitos entram por
 * parâmetro (rota passa o Prisma; teste passa falsos).
 *   - no máximo 5 tentativas por módulo, por pessoa, em 24 h corridas (a 6ª não grava nada). Conta DEPOIS de gravar:
 *     se passou do limite (pedidos em paralelo), apaga a própria linha e recusa — o limite vale mesmo em rajada;
 *   - aprovou → AURA quest_node ("<curso>:<no>"), idempotente;
 *   - aprovou e a trilha está completa (lido do banco DEPOIS de gravar) → AURA quest_completed ("<curso>") + a credencial
 *     do curso. Os dois são idempotentes no banco, então chamar de novo é seguro — e é o que recupera uma credencial que
 *     falhou (Crossmint fora) ou dois módulos finais aprovados ao mesmo tempo (cada um via 9/10 antes de gravar).
 */
import type { GrantInput } from "@/lib/aura/ledger";

export const LIMITE_TENTATIVAS = 5;
export const ERRO_LIMITE = "Você já tentou 5 vezes hoje. Revise o estudo e volte amanhã.";
const DIA_MS = 24 * 3600_000;

export type DbQuest = {
  questProva: {
    count(a: { where: Record<string, unknown> }): Promise<number>;
    create(a: { data: Record<string, unknown> }): Promise<{ id: string }>;
    delete(a: { where: { id: string } }): Promise<unknown>;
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
    // marketplace na devnet (P5 enxuto): o Examiner convida a publicar com selo e virar curso
    void import("@/lib/mercado/convite").then(({ convidarAposTrilhaReal }) => convidarAposTrilhaReal(userId, cursoId)).catch(() => undefined);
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
  const janela = { userId: e.userId, cursoId: e.cursoId, noId: e.noId, createdAt: { gte: new Date(agora.getTime() - DIA_MS) } };
  if ((await db.questProva.count({ where: janela })) >= LIMITE_TENTATIVAS) return { ok: false, code: "limite" };

  const { acertos, total, aprovado } = e.resultado;
  const linha = await db.questProva.create({ data: { userId: e.userId, cursoId: e.cursoId, noId: e.noId, acertos, total, aprovado, createdAt: agora } });
  // rajada: várias passaram no count acima ao mesmo tempo → quem estourou o limite desfaz a própria tentativa
  if ((await db.questProva.count({ where: janela })) > LIMITE_TENTATIVAS) {
    await db.questProva.delete({ where: { id: linha.id } }).catch(() => undefined);
    return { ok: false, code: "limite" };
  }

  if (aprovado) {
    await efeitos.grant(db, { userId: e.userId, source: "quest_node", refId: `${e.cursoId}:${e.noId}`, reason: `Trilha ${e.titulo}: módulo aprovado` });
  }
  const depois = await aprovadosDe(db, e.userId, e.cursoId);
  const completo = e.nos.length > 0 && e.nos.every((n) => depois.has(n));
  if (aprovado && completo) {
    await efeitos.grant(db, { userId: e.userId, source: "quest_completed", refId: e.cursoId, reason: `Trilha ${e.titulo} concluída` });
    efeitos.aoConcluir(e.userId, e.cursoId, e.titulo);
  }
  return { ok: true, aprovado, aprovados: e.nos.filter((n) => depois.has(n)), completou: completo };
}
