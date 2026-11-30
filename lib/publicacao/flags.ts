/**
 * lib/publicacao/flags.ts — a flag da PUBLICAÇÃO COM SELO (P4). RUNTIME, lida no servidor. Precisa das Mensagens (P1,
 * o exame acontece no chat do Examiner) e das trilhas (P3, a prova de conhecimento). Desligada (ou faltando uma das
 * duas): o modal de publicar fica como antes, /api/estudos/exame* e "assumir" dão 404, nenhum exame é interceptado.
 */
import { NextResponse } from "next/server";
import { publicacaoOn } from "./ligada";

export { publicacaoOn };

export function exigirPublicacao(): NextResponse | null {
  return publicacaoOn() ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}
