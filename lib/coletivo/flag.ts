/**
 * lib/coletivo/flag.ts — ESTUDO COLETIVO (docs/superpowers/specs/2026-12-05-estudo-coletivo-design.md).
 * Flag de runtime lida no servidor. Só vale com o canal do Escritório (ou as Mensagens) ligado: o teste coletivo e a
 * conversa da turma moram num Canal, e as rotas /api/canal exigem uma das duas.
 * Desligada: /api/coletivo/* dá 404 e a entrada na Sala de Estudos some.
 */
import { NextResponse } from "next/server";

type Env = Record<string, string | undefined>;
const on = (v: string | undefined) => v === "1" || v === "true";

/** o canal existe? (mesma regra de lib/canal/server exigirFlag: Escritório OU Mensagens) */
const canalLigado = (env: Env): boolean =>
  on(env.NEXT_PUBLIC_ESCRITORIO_COWORK) || on(env.ESCRITORIO_COWORK) || on(env.MENSAGENS);

export const coletivoOn = (env: Env = process.env): boolean => env.ESTUDO_COLETIVO === "1" && canalLigado(env);

export function exigirColetivo(): NextResponse | null {
  return coletivoOn() ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}
