/**
 * lib/coletivo/flag.ts — ESTUDO COLETIVO (docs/superpowers/specs/2026-12-05-estudo-coletivo-design.md).
 * Flag de runtime lida no servidor. Só vale com o canal do Escritório (ou as Mensagens) ligado: o teste coletivo e a
 * conversa da turma moram num Canal, e as rotas /api/canal exigem uma das duas.
 * Desligada: /api/coletivo/* dá 404 e a entrada na Sala de Estudos some.
 */
import { NextResponse } from "next/server";
import { escritorioCowork } from "@/lib/canal/flags";
import { mensagensOn } from "@/lib/mensagens/flags";

type Env = Record<string, string | undefined>;
const on = (v: string | undefined) => v === "1" || v === "true";

/** o canal existe? (mesma regra de lib/canal/server exigirFlag: Escritório OU Mensagens) — só pra env passado à mão */
const canalNoEnv = (env: Env): boolean =>
  on(env.NEXT_PUBLIC_ESCRITORIO_COWORK) || on(env.ESCRITORIO_COWORK) || on(env.MENSAGENS);

/**
 * ATENÇÃO (prod, 05/12): NEXT_PUBLIC_ESCRITORIO_COWORK é build-arg — o Next a EMBUTE onde o código escreve
 * `process.env.NEXT_PUBLIC_…` literalmente, e no container ela NÃO existe em runtime. Lida como `env.NEXT_PUBLIC_…`
 * (objeto qualquer) ela vinha vazia e a sala ficava desligada com ESTUDO_COLETIVO=1. Por isso, com o env do processo,
 * a resposta vem SÓ das funções do próprio canal (escritorioCowork/mensagensOn), que leem do jeito que o build embute —
 * as mesmas que travam /api/canal: a sala nunca liga com o canal desligado. `canalNoEnv` é só pra env passado à mão.
 */
export const coletivoOn = (env: Env = process.env): boolean =>
  env.ESTUDO_COLETIVO === "1" && (env === process.env ? escritorioCowork() || mensagensOn() : canalNoEnv(env));

export function exigirColetivo(): NextResponse | null {
  return coletivoOn() ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}
