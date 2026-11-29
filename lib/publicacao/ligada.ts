/** lib/publicacao/ligada.ts — `publicacaoOn` PURO (sem next/server). P4 só funciona com P1 (chat) e P3 (trilhas) ligados. */
const on = (v: string | undefined) => v === "1" || v === "true";
export const publicacaoOn = (): boolean => on(process.env.PUBLICAR_VERIFICADO) && on(process.env.MENSAGENS) && on(process.env.QUEST_PROVA);
