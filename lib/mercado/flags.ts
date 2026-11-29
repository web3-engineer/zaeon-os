/**
 * lib/mercado/flags.ts — o MARKETPLACE na devnet (comprar e criar cursos). Precisa das trilhas (QUEST_PROVA: a prova do
 * curso comprado é corrigida no servidor) e da publicação com selo (PUBLICAR_VERIFICADO: só autor verificado cria curso).
 * Desligado: /api/mercado/* dá 404 e a vitrine fica como antes.
 */
import { NextResponse } from "next/server";
import { questOn } from "@/lib/quest/ligada";
import { publicacaoOn } from "@/lib/publicacao/ligada";
import { mercadoOn, cloakOn } from "./ligada";

export { mercadoOn, cloakOn };

export const mercadoCompleto = (): boolean => mercadoOn() && questOn() && publicacaoOn();

export function exigirMercado(): NextResponse | null {
  return mercadoCompleto() ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}
