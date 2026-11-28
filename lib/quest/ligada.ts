/** lib/quest/ligada.ts — `questOn` PURO (sem next/server): o catálogo da Forja e as trilhas do P2 leem daqui. */
export const questOn = (): boolean => process.env.QUEST_PROVA === "1" || process.env.QUEST_PROVA === "true";
