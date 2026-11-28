/**
 * lib/pedidos/quests.ts — as TRILHAS que qualificam alguém a publicar com selo sobre um tema (spec §5 P3/P4).
 * Vazia no P2: todo pedido nasce "aguardando trilha". O P3 acrescenta a Solana Blockchain Basics.
 */
export type Quest = { cursoId: string; titulo: string; termos: string[] };

export const QUESTS: readonly Quest[] = [];

export const nomeDaQuest = (cursoId: string | null | undefined, quests: readonly Quest[] = QUESTS): string | null =>
  (cursoId && quests.find((q) => q.cursoId === cursoId)?.titulo) || null;
