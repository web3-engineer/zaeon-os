/**
 * FÓRUM DE ESTUDOS (PURO, client-safe) — docs/superpowers/specs/2026-12-06-forum-estudos-design.md.
 * O board compartilhado (BoardEstudos) abre como um FEED de fórum sobre os MESMOS cards do canvas:
 *  - TEMA = card sem pai (ou com pai que não existe mais); o mais novo fica em cima;
 *  - SUBCARD = card com pai; aparece embaixo do tema, recuado pelo nível.
 * "Ver como board" mostra o canvas de sempre. Nada é convertido nem apagado: o fórum é outra forma de desenhar.
 * Flag de runtime FORUM_ESTUDOS (servidor); o cliente sabe pelo `forum` do GET /api/estudos/board.
 */
import { NextResponse } from "next/server";
import { ID_YOUTUBE, type CardEstudo } from "@/lib/estudos/board";

type Env = Record<string, string | undefined>;
export const forumOn = (env: Env = process.env): boolean => env.FORUM_ESTUDOS === "1" || env.FORUM_ESTUDOS === "true";
export function exigirForum(): NextResponse | null {
  return forumOn() ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}

/** quanto a pessoa pode pedir de vídeo por card e o tamanho da resposta da IA no "Perguntar à IA" */
export const MAX_VIDEOS_POR_CARD = 20;
export const MAX_RESPOSTA_IA = 2000;

export type NoFeed = { card: CardEstudo; nivel: number };

/** a idade de um card pra ordem do feed: `em` (ms); os antigos (sem `em`) contam 0 e desempatam pela posição na lista */
const ordem = (cards: readonly CardEstudo[]) => {
  const pos = new Map(cards.map((c, i) => [c.id, i] as const));
  return (a: CardEstudo, b: CardEstudo) => (b.em ?? 0) - (a.em ?? 0) || pos.get(b.id)! - pos.get(a.id)!;
};

/** os TEMAS do feed (cards sem pai válido), o mais novo primeiro */
export function temasDoFeed(cards: readonly CardEstudo[]): CardEstudo[] {
  const ids = new Set(cards.map((c) => c.id));
  return cards.filter((c) => !c.pai || !ids.has(c.pai) || emLaco(cards, c)).sort(ordem(cards));
}

/** o card não tem nada para mostrar: sem título, texto, vídeo nem fontes (#926 PR 2: no fórum, um card assim sem
 *  subcards não vira tema — aparecia "ESPECULAÇÃO (sem texto)" no topo do feed) */
export function cardVazio(c: CardEstudo): boolean {
  return !c.titulo?.trim() && !c.corpo?.trim() && !c.video && !c.fontes?.length;
}

/** o card está num laço de pais (a→b→a)? Um laço não tem tema: o primeiro dele na lista vira tema */
function emLaco(cards: readonly CardEstudo[], c: CardEstudo): boolean {
  const porId = new Map(cards.map((k) => [k.id, k] as const)), vistos = new Set<string>([c.id]);
  let p = c.pai ? porId.get(c.pai) : undefined;
  while (p) {
    if (vistos.has(p.id)) return p.id === c.id && primeiroDoLaco(cards, c) === c.id;
    vistos.add(p.id); p = p.pai ? porId.get(p.pai) : undefined;
  }
  return false;
}
function primeiroDoLaco(cards: readonly CardEstudo[], inicio: CardEstudo): string {
  const porId = new Map(cards.map((k) => [k.id, k] as const)), noLaco = new Set<string>();
  let p: CardEstudo | undefined = inicio;
  while (p && !noLaco.has(p.id)) { noLaco.add(p.id); p = p.pai ? porId.get(p.pai) : undefined; }
  return cards.find((k) => noLaco.has(k.id))!.id;
}

/** os SUBCARDS de um tema, em pré-ordem (cada filho seguido dos seus), filhos na ordem de criação; sem laço */
export function arvoreDoTema(cards: readonly CardEstudo[], temaId: string): NoFeed[] {
  const pos = new Map(cards.map((c, i) => [c.id, i] as const));
  const criacao = (a: CardEstudo, b: CardEstudo) => (a.em ?? 0) - (b.em ?? 0) || pos.get(a.id)! - pos.get(b.id)!;
  const out: NoFeed[] = [], vistos = new Set<string>([temaId]);
  const descer = (id: string, nivel: number) => {
    for (const f of cards.filter((c) => c.pai === id && !vistos.has(c.id)).sort(criacao)) {
      vistos.add(f.id); out.push({ card: f, nivel }); descer(f.id, nivel + 1);
    }
  };
  descer(temaId, 1);
  return out;
}

/** o card e todos os descendentes (apagar um tema no fórum leva os subcards junto) */
export function subarvore(cards: readonly CardEstudo[], id: string): string[] {
  return [id, ...arvoreDoTema(cards, id).map((n) => n.card.id)];
}

/** o id do YouTube de um link (watch?v=, youtu.be/, /embed/, /shorts/) — qualquer outra coisa: null */
export function idDoYoutube(url: unknown): string | null {
  if (typeof url !== "string") return null;
  let u: URL;
  try { u = new URL(url.trim()); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = u.searchParams.get("v") ?? (/^\/(embed|shorts|live)\/([\w-]{11})/.exec(u.pathname)?.[2] ?? null);
  }
  return id && ID_YOUTUBE.test(id) ? id : null;
}

const limpo = (s: string | undefined, max: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
/** a busca de vídeo de um card: o assunto (título, ou o começo do texto), o tema de cima e o que a pessoa disse que faltou */
export function buscaDoVideo(card: Pick<CardEstudo, "titulo" | "corpo">, pai?: Pick<CardEstudo, "titulo" | "corpo"> | null, motivos: readonly string[] = []): string {
  const assunto = limpo(card.titulo, 120) || limpo(card.corpo, 120);
  const contexto = pai ? limpo(pai.titulo, 80) || limpo(pai.corpo, 80) : "";
  const pedidos = motivos.map((m) => limpo(m, 60)).filter(Boolean).slice(-3);
  return [assunto, contexto && contexto !== assunto ? contexto : "", ...pedidos].filter(Boolean).join(" ").slice(0, 240);
}
