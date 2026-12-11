/**
 * lib/reuniao/registro.ts — o decision record de um nó (agent-council) e o seu normalizador (PURO).
 *
 * L3: todo registro tem EXATAMENTE 1 próximo passo por pessoa, concreto (verbo + objeto + onde) e com
 * prazo. Sem isso o registro é inválido e `normalizarRegistro` devolve `null`.
 */
import type { EncerradaPor, Opcao } from "./tipos";
import type { Voto } from "./voto";
import { extrairJson, obj, str } from "./json";

export type PassoDaPessoa = { userId: string; passo: string; onde: string; prazoDias: number };
export type Registro = {
  pauta: string; opcoes: Opcao[]; votos: Voto[]; escolhida: string | null; motivo: string;
  consenso: string; passos: PassoDaPessoa[]; hipoteses: string[]; encerradaPor: EncerradaPor;
};

export const PRAZO_MIN = 1, PRAZO_MAX = 14, PRAZO_PADRAO = 3;

/** Passo concreto = começa por verbo no infinitivo ("Escrever…", "Pôr…") e tem objeto (≥ 2 palavras). */
export function passoConcreto(passo: string): boolean {
  const palavras = passo.trim().split(/\s+/).filter(Boolean);
  if (palavras.length < 2) return false;
  return /^[a-zà-ú]+(ar|er|ir|or|ôr)(-[a-zà-ú]+)?$/i.test(palavras[0].replace(/[^\p{L}-]/gu, ""));
}

export function normalizarRegistro(
  raw: unknown,
  ctx: {
    pessoas: string[]; opcoes: Opcao[]; votos: Voto[];
    /** Título da pauta, vencedora da apuração (o PI só desempata quando é `null`) e como a reunião acabou. */
    pauta?: string; escolhida?: string | null; encerradaPor?: EncerradaPor;
  },
): Registro | null {
  const o = obj(extrairJson(raw));
  const brutos = Array.isArray(o.passos) ? o.passos.map(obj) : [];
  const passos: PassoDaPessoa[] = [];
  for (const userId of ctx.pessoas) {
    const p = brutos.find((x) => x.userId === userId);
    if (!p) return null;
    const passo = str(p.passo, 280), onde = str(p.onde, 160);
    if (!passoConcreto(passo) || onde.length < 2) return null;
    const n = Math.round(Number(p.prazoDias));
    passos.push({ userId, passo, onde, prazoDias: Number.isFinite(n) ? Math.min(PRAZO_MAX, Math.max(PRAZO_MIN, n)) : PRAZO_PADRAO });
  }
  const doPi = typeof o.escolhida === "string" && ctx.opcoes.some((x) => x.id === o.escolhida) ? (o.escolhida as string) : null;
  return {
    pauta: ctx.pauta ?? str(o.pauta, 300),
    opcoes: ctx.opcoes,
    votos: ctx.votos,
    escolhida: ctx.escolhida ?? doPi,
    motivo: str(o.motivo, 1200),
    consenso: str(o.consenso, 1200),
    passos,
    hipoteses: (Array.isArray(o.hipoteses) ? o.hipoteses : []).map((h) => str(h, 300)).filter(Boolean).slice(0, 12),
    encerradaPor: ctx.encerradaPor ?? "fim",
  };
}
