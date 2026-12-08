/**
 * lib/mensagens/flags.ts — a flag das MENSAGENS (conversas estilo WhatsApp sobre os canais do Escritório).
 * RUNTIME, lida no servidor (padrão ARVORE_NEURONAL): sem NEXT_PUBLIC_* nem build-arg. Desligada por padrão.
 *   MENSAGENS=1 → /api/mensagens* e /api/canal/[id]/lida respondem; a aba Mensagens aparece no lab.
 * O cliente descobre se está ligada pelo GET /api/mensagens?resumo=2 ({ ligado: false } = desligada; #936: era 404 — o ?resumo=1 dos bundles antigos ainda é).
 */
import { NextResponse } from "next/server";

const on = (v: string | undefined) => v === "1" || v === "true";

export const mensagensOn = (): boolean => on(process.env.MENSAGENS);

/** 404 quando desligada (o merge não muda nada até ligar). */
export function exigirMensagens(): NextResponse | null {
  return mensagensOn() ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}
