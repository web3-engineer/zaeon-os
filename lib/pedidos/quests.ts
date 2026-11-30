/**
 * lib/pedidos/quests.ts — as TRILHAS que qualificam alguém a publicar com selo sobre um tema (spec §5 P3/P4).
 * P3: a Solana Blockchain Basics (curso-trilha com prova corrigida no servidor). Só vale com QUEST_PROVA ligada —
 * desligada, `questsAtivas()` é vazia e todo pedido segue "aguardando trilha".
 */
import { questOn } from "@/lib/quest/ligada";

export type Quest = { cursoId: string; titulo: string; termos: string[] };

/** "solana" sozinha basta (trilha de 1 termo): "blockchain do bitcoin" não casa. */
export const QUESTS: readonly Quest[] = [
  { cursoId: "solana-basico", titulo: "Solana Blockchain Basics", termos: ["solana"] },
];

export const questsAtivas = (): readonly Quest[] => (questOn() ? QUESTS : []);

export const nomeDaQuest = (cursoId: string | null | undefined, quests: readonly Quest[] = questsAtivas()): string | null =>
  (cursoId && quests.find((q) => q.cursoId === cursoId)?.titulo) || null;
