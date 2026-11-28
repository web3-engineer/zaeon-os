/**
 * lib/pedidos/pedidos.ts — o núcleo PURO dos pedidos de estudo (P2): a chave que junta pedidos iguais, a validação
 * do que o agente manda, o casamento tema → trilha (lib/pedidos/quests) e o cartão que o chat e o Marketplace mostram.
 */
import type { Quest } from "./quests";

export const LIMITES = { tituloMin: 3, titulo: 120, descricao: 1000, nicho: 60, tags: 6, tag: 30 } as const;

/**
 * "  Solana  BÁSICO!! " → "solana basico": dois pedidos com a mesma chave são o MESMO pedido. Letras de QUALQUER
 * alfabeto ficam (区块链, 블록체인, блокчейн), e `+`/`#` também (C++ ≠ C#); o resto vira espaço.
 */
export function chaveDoTitulo(titulo: string): string {
  return semAcento(String(titulo ?? "")).normalize("NFC").toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, " ").replace(/\s+/g, " ").trim();
}

export const MAX_PEDIDOS = 60;

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/**
 * A pessoa está PEDINDO um estudo novo? Regra determinística (como pedeLivro): "quero pedir um estudo sobre X",
 * "faz um pedido de estudo de X", "queria uma pesquisa sobre X". "o que é um estudo de caso?" não é.
 */
export function pedeEstudo(texto: string): boolean {
  const t = semAcento(texto).toLowerCase();
  return /\bpedido de (estudo|pesquisa)\b/.test(t)
    || /\bped(ir|indo|i|e) (um |uma |o |a )?(novo |nova )?(estudo|pesquisa)\b/.test(t)
    || /\b(quero|queria|gostaria de|preciso de) (um |uma )(novo |nova )?(estudo|pesquisa) (sobre|de|em|a respeito)\b/.test(t);
}

/** O tema do pedido: o que vem depois de "estudo sobre/de/em"; sem isso, a frase toda. A descrição é a frase. */
export function temaDoPedido(objetivo: string): { titulo: string; descricao: string } {
  const descricao = objetivo.trim();
  const m = /\b(?:estudo|pesquisa)\s+(?:sobre|de|em|a respeito de)\s+(.+)$/i.exec(descricao);
  const titulo = (m?.[1] ?? descricao).replace(/[\s.!?;:,]+$/, "").trim().slice(0, LIMITES.titulo);
  return { titulo, descricao };
}

export type PedidoNormalizado = { titulo: string; descricao: string; nicho: string; tags: string[] };

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function normalizarPedido(entrada: unknown): { ok: true; pedido: PedidoNormalizado } | { ok: false; erro: string } {
  const e = (entrada && typeof entrada === "object" ? entrada : {}) as Record<string, unknown>;
  const titulo = texto(e.titulo, LIMITES.titulo);
  if (titulo.length < LIMITES.tituloMin || !chaveDoTitulo(titulo)) return { ok: false, erro: "Diga em poucas palavras o tema do estudo." };
  const descricao = typeof e.descricao === "string" ? e.descricao.trim().slice(0, LIMITES.descricao) : "";
  const tags = Array.isArray(e.tags)
    ? [...new Set(e.tags.filter((t): t is string => typeof t === "string").map((t) => t.trim().toLowerCase()).filter((t) => t && t.length <= LIMITES.tag))].slice(0, LIMITES.tags)
    : [];
  return { ok: true, pedido: { titulo, descricao, nicho: texto(e.nicho, LIMITES.nicho), tags } };
}

/**
 * Tema → trilha: a quest cujos `termos` mais aparecem no texto. Precisa de 2 termos em comum (ou 1, quando a
 * quest só tem 1 termo) — "blockchain do bitcoin" não é Solana. Empate: a primeira da lista.
 */
export function cursoDoTema(texto: string, quests: readonly Quest[]): string | null {
  const tokens = new Set(chaveDoTitulo(texto).split(" ").filter(Boolean));
  let melhor: { cursoId: string; n: number } | null = null;
  for (const q of quests) {
    const termos = [...new Set(q.termos.map(chaveDoTitulo).filter(Boolean))];
    const n = termos.filter((t) => tokens.has(t)).length;
    const minimo = termos.length === 1 ? 1 : 2;
    if (n >= minimo && (!melhor || n > melhor.n)) melhor = { cursoId: q.cursoId, n };
  }
  return melhor?.cursoId ?? null;
}

export type PedidoLinha = { slug: string; titulo: string; descricao: string; nicho: string; status: string; apoiadores: string[] };
export type CartaoPedido = { slug: string; titulo: string; descricao: string; nicho: string; status: string; apoios: number; autor: string; quest: string | null };

/** O cartão do pedido (chat e Marketplace). Quem pediu conta como o primeiro apoio. */
export function paraCartao(p: PedidoLinha, nomes: { autor: string; quest: string | null }): CartaoPedido {
  return { slug: p.slug, titulo: p.titulo, descricao: p.descricao, nicho: p.nicho, status: p.status, apoios: new Set(p.apoiadores ?? []).size + 1, autor: nomes.autor, quest: nomes.quest };
}
