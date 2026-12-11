/**
 * lib/conselho/flag.ts — flags e tetos do Conselho (runtime, desligadas por padrão).
 *   ESTUDO_CONSELHO=1            conselho, árvore e painel (só vale com ESTUDO_ARTEFATO=1)
 *   ESTUDO_ACOMPANHAR=1          o ciclo do acompanhante (só vale com ESTUDO_CONSELHO=1)
 *   ESTUDO_ACOMPANHAR_WHATSAPP=1 o degrau do WhatsApp (só vale com ESTUDO_ACOMPANHAR=1)
 * Com tudo desligado nenhum comportamento muda. Zero NEXT_PUBLIC_*: a tela descobre por `recursos.conselho`.
 */
import { estudoArtefatoOn } from "@/lib/estudo/flag";

type Env = Record<string, string | undefined>;

export const conselhoOn = (env: Env = process.env): boolean => env.ESTUDO_CONSELHO === "1" && estudoArtefatoOn(env);
export const acompanharOn = (env: Env = process.env): boolean => env.ESTUDO_ACOMPANHAR === "1" && conselhoOn(env);
export const acompanharWhatsAppOn = (env: Env = process.env): boolean => env.ESTUDO_ACOMPANHAR_WHATSAPP === "1" && acompanharOn(env);

const inteiro = (v: string | undefined, padrao: number, min: number, max: number): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && v?.trim() ? Math.min(max, Math.max(min, n)) : padrao;
};

/** L7: rodadas ≤ 3 (padrão 2). */
export const rodadasDoConselho = (env: Env = process.env): number => inteiro(env.CONSELHO_RODADAS, 2, 1, 3);
/** L7: teto de chamadas por nó (padrão 30). */
export const tetoPorNo = (env: Env = process.env): number => inteiro(env.CONSELHO_TETO_CHAMADAS_NO, 30, 5, 200);
/** L7: teto de chamadas por estudo por dia (padrão 120). */
export const tetoPorEstudoDia = (env: Env = process.env): number => inteiro(env.CONSELHO_TETO_ESTUDO_DIA, 120, 5, 2000);

/** Quantos conselhos NOVOS a mesma pessoa pode abrir por dia (cada um custa dezenas de chamadas de modelo). */
export const CONSELHOS_POR_PESSOA_DIA = 5;
