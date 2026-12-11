/**
 * lib/conselho/brainstorm.ts — o brainstorm de inovação do nível 3, "idear" (§6.B).
 *
 * 1. Divergir: cada membro, isolado, propõe 1–2 ideias.
 * 2. Revisão cega (llm-council): as ideias são embaralhadas (seed = estudoId) e rotuladas A, B, C…;
 *    cada membro ranqueia AS DOS OUTROS sem saber o autor. Pontuação de Borda.
 * 3. Convergir: o top 3 vira `Opcao[]` do nível 3; o `runReuniao` debate e a votação escolhe.
 * As decisões (rotular, visão de cada um, Borda) são PURAS; o modelo entra por `deps`.
 */
import type { Opcao } from "@/lib/reuniao/tipos";
import { extrairJson, obj, str } from "@/lib/reuniao/json";

export type Ideia = { titulo: string; comoFunciona: string; porQueENovo: string; menorProvaPossivel: string };
export type IdeiaComAutor = Ideia & { autor: string };
export type IdeiaRotulada = Ideia & { rotulo: string };

export const IDEIAS_POR_MEMBRO = 2, TOP = 3;

export function normalizarIdeias(raw: unknown): Ideia[] {
  const o = extrairJson(raw);
  const arr = Array.isArray(o) ? o : Array.isArray(obj(o).ideias) ? (obj(o).ideias as unknown[]) : [];
  return arr.map(obj).map((i) => ({
    titulo: str(i.titulo, 120), comoFunciona: str(i.comoFunciona, 500), porQueENovo: str(i.porQueENovo, 400), menorProvaPossivel: str(i.menorProvaPossivel, 300),
  })).filter((i) => i.titulo && i.comoFunciona).slice(0, IDEIAS_POR_MEMBRO);
}

/** PRNG determinístico a partir de uma string (mulberry32 sobre um hash FNV-1a). */
function prng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rotuloDe = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(65 + (i % 26))}${Math.floor(i / 26)}`);

/** Embaralha (Fisher–Yates com seed) e rotula. Devolve as ideias rotuladas (SEM autor) e o gabarito rótulo → autor. */
export function rotular(ideias: IdeiaComAutor[], seed: string): { rotuladas: IdeiaRotulada[]; autorDe: Record<string, string> } {
  const xs = [...ideias];
  const r = prng(seed);
  for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; }
  const autorDe: Record<string, string> = {};
  const rotuladas = xs.map(({ autor, ...ideia }, i) => { const rotulo = rotuloDe(i); autorDe[rotulo] = autor; return { ...ideia, rotulo }; });
  return { rotuladas, autorDe };
}

/** O que `agentKey` ranqueia: só as ideias DOS OUTROS (o autor nunca vê o próprio rótulo). */
export const visaoDe = (agentKey: string, rotuladas: IdeiaRotulada[], autorDe: Record<string, string>): IdeiaRotulada[] =>
  rotuladas.filter((i) => autorDe[i.rotulo] !== agentKey);

export function normalizarRanking(raw: unknown, validos: string[]): string[] {
  const o = extrairJson(raw);
  const arr = Array.isArray(o) ? o : Array.isArray(obj(o).ranking) ? (obj(o).ranking as unknown[]) : [];
  const out: string[] = [];
  for (const x of arr) { const r = String(x ?? "").trim().toUpperCase(); if (validos.includes(r) && !out.includes(r)) out.push(r); }
  return out;
}

/** Borda: num universo de N rótulos, a 1ª posição vale N−1, a 2ª N−2… Empate → o menor rótulo. */
export function borda(rankings: string[][], rotulos: string[]): { rotulo: string; pontos: number }[] {
  const pontos = new Map(rotulos.map((r) => [r, 0]));
  const n = rotulos.length;
  for (const rk of rankings) rk.forEach((r, pos) => { if (pontos.has(r)) pontos.set(r, pontos.get(r)! + Math.max(0, n - 1 - pos)); });
  return [...pontos.entries()].map(([rotulo, p]) => ({ rotulo, pontos: p }))
    .sort((a, b) => b.pontos - a.pontos || a.rotulo.localeCompare(b.rotulo));
}

export const opcaoDaIdeia = (i: IdeiaRotulada): Opcao => ({
  id: i.rotulo, titulo: i.titulo,
  racional: [i.comoFunciona, i.porQueENovo && `Novo: ${i.porQueENovo}`, i.menorProvaPossivel && `Menor prova: ${i.menorProvaPossivel}`].filter(Boolean).join(" "),
});

export const PROMPT_PROPOR =
  `Proponha de 1 a ${IDEIAS_POR_MEMBRO} ideias de como este estudo pode virar algo real e NOVO, pelo olhar do seu papel. ` +
  `Você está sozinho: não viu as ideias dos outros. Responda SÓ com JSON ` +
  `{"ideias":[{"titulo":"","comoFunciona":"","porQueENovo":"","menorProvaPossivel":""}]}.`;

export function promptRanquear(ideias: IdeiaRotulada[]): string {
  return (
    `Ranqueie as ideias abaixo, da melhor para a pior, pelos seus critérios de especialista. Você não sabe quem propôs cada uma: julgue a ideia.\n\n` +
    ideias.map((i) => `(${i.rotulo}) ${i.titulo}\n  Como funciona: ${i.comoFunciona}\n  Por que é novo: ${i.porQueENovo}\n  Menor prova: ${i.menorProvaPossivel}`).join("\n\n") +
    `\n\nResponda SÓ com JSON {"ranking":["${ideias.map((i) => i.rotulo).join('","')}"]} na SUA ordem.`
  );
}

export type DepsBrainstorm = {
  propor(agentKey: string, prompt: string): Promise<unknown>;
  ranquear(agentKey: string, prompt: string): Promise<unknown>;
};
export type Brainstorm = { opcoes: Opcao[]; rotuladas: IdeiaRotulada[]; autorDe: Record<string, string>; placar: { rotulo: string; pontos: number }[]; chamadas: number };

/** Sequencial e na ordem dos membros (nada de Promise.all dentro de um nó). Falha de um membro não derruba o brainstorm. */
export async function brainstorm(membros: string[], seed: string, d: DepsBrainstorm): Promise<Brainstorm> {
  let chamadas = 0;
  const ideias: IdeiaComAutor[] = [];
  for (const k of membros) {
    chamadas++;
    try { for (const i of normalizarIdeias(await d.propor(k, PROMPT_PROPOR))) ideias.push({ ...i, autor: k }); } catch { /* sem ideia deste membro */ }
  }
  const { rotuladas, autorDe } = rotular(ideias, seed);
  const rotulos = rotuladas.map((i) => i.rotulo);
  const rankings: string[][] = [];
  if (rotuladas.length > 1) {
    for (const k of membros) {
      const visao = visaoDe(k, rotuladas, autorDe);
      if (visao.length < 2) continue;
      chamadas++;
      try { rankings.push(normalizarRanking(await d.ranquear(k, promptRanquear(visao)), visao.map((i) => i.rotulo))); } catch { /* sem ranking */ }
    }
  }
  const placar = borda(rankings, rotulos);
  const opcoes = placar.slice(0, TOP).map((p) => opcaoDaIdeia(rotuladas.find((i) => i.rotulo === p.rotulo)!));
  return { opcoes, rotuladas, autorDe, placar, chamadas };
}
