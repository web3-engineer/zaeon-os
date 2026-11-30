/**
 * lib/pedidos/bloco.ts — lê o bloco ```pedido-estudo que o CÓDIGO põe no fim da resposta do agente (lib/pedidos/tool
 * anexarPedido) e devolve o cartão. PURO. Qualquer coisa fora do formato → null (o ChatMarkdown mostra como código):
 * um bloco forjado não vira cartão, e o link do cartão só sai de um slug [a-z0-9-].
 */
import { LIMITES, type CartaoPedido } from "./pedidos";

export const SLUG_PEDIDO = /^[a-z0-9-]{1,60}$/;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

export function cartaoDoBloco(lang: string, conteudo: string): CartaoPedido | null {
  if (lang !== "pedido-estudo") return null;
  let j: Record<string, unknown>;
  try { j = JSON.parse(conteudo); } catch { return null; }
  if (!j || typeof j !== "object" || typeof j.slug !== "string" || !SLUG_PEDIDO.test(j.slug) || typeof j.titulo !== "string") return null;
  const apoios = Number.isInteger(j.apoios) && (j.apoios as number) >= 1 ? (j.apoios as number) : 1;
  return {
    slug: j.slug,
    titulo: str(j.titulo, LIMITES.titulo),
    descricao: str(j.descricao, LIMITES.descricao),
    nicho: str(j.nicho, LIMITES.nicho),
    status: str(j.status, 20) || "aberto",
    apoios,
    autor: str(j.autor, 80) || "Alguém",
    quest: typeof j.quest === "string" ? j.quest.slice(0, 120) : null,
  };
}

export const linkDoPedido = (slug: string) => `/research-lab?tab=sala-de-estudos&aba=marketplace&pedido=${slug}`;
