/**
 * lib/quest/flags.ts — a flag das TRILHAS com prova corrigida no servidor (P3). RUNTIME, lida no servidor (como
 * MENSAGENS/PEDIDOS_ESTUDO). Desligada: o curso-trilha não aparece nem resolve, /api/studio/forja/prova dá 404 e a
 * lista de trilhas do P2 fica vazia.
 */
import { NextResponse } from "next/server";

const on = (v: string | undefined) => v === "1" || v === "true";

export const questOn = (): boolean => on(process.env.QUEST_PROVA);

export function exigirQuest(): NextResponse | null {
  return questOn() ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}
