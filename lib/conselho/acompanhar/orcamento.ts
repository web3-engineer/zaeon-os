/**
 * lib/conselho/acompanhar/orcamento.ts — A1: no máximo 1 contato proativo por pessoa por DIA (somando todos os
 * estudos e a Zaeon proativa, `kind` "zaeon:*") e no máximo 3 por estudo por SEMANA. PURO.
 */
import { localParts } from "@/lib/whatsapp/policy";

export type Orcamento = { contatosHoje: number; contatosSemanaNoEstudo: number };
export const MAX_POR_DIA = 1, MAX_POR_ESTUDO_SEMANA = 3;
const SEMANA = 7 * 24 * 3600_000;

export function cabeNoOrcamento(o: Orcamento): boolean {
  return o.contatosHoje < MAX_POR_DIA && o.contatosSemanaNoEstudo < MAX_POR_ESTUDO_SEMANA;
}

/** O dia no fuso DA PESSOA ("2026-12-10"): é nele que o "1 por dia" vira. */
export function diaLocal(em: number, tz?: string): string {
  return localParts(new Date(em), tz).dateKey;
}

/** Um contato proativo já feito a `userId`: do conselho (com `estudoId`) ou da Zaeon (`kind` "zaeon:*", sem estudo). */
export type ContatoFeito = { userId: string; estudoId?: string | null; em: number; kind?: string | null };
export const contaNoDia = (c: ContatoFeito): boolean => !!c.estudoId || String(c.kind ?? "").startsWith("zaeon:") || String(c.kind ?? "").startsWith("conselho:");

export function orcamentoDe(feitos: ContatoFeito[], a: { userId: string; estudoId: string; agora: number; tz?: string }): Orcamento {
  const hoje = diaLocal(a.agora, a.tz);
  let contatosHoje = 0, contatosSemanaNoEstudo = 0;
  for (const c of feitos) {
    if (c.userId !== a.userId || c.em > a.agora) continue;
    if (contaNoDia(c) && diaLocal(c.em, a.tz) === hoje) contatosHoje++;
    if (c.estudoId === a.estudoId && a.agora - c.em < SEMANA) contatosSemanaNoEstudo++;
  }
  return { contatosHoje, contatosSemanaNoEstudo };
}
