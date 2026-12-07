/**
 * lib/mercado/vitrinePaga.ts — na VITRINE, com o marketplace na devnet ligado: o item é PAGO (lib/mercado/catalogoPago)
 * e já é da pessoa (compra confirmada na rede, GET /api/mercado/compras)? Pastas de pesquisa e o curso de autor ficam
 * de fora: a pasta é aberta, e o curso de autor tem o checkout dele. PURO.
 */
import type { ItemVitrine } from "@/lib/estudos/vitrine";
import { precoUsdDoItem } from "./catalogoPago";

export function compraDoItem(it: ItemVitrine, m: { ligado: boolean; itens: readonly string[] }): { pago: boolean; precoUsd: number; meu: boolean } {
  if (!m.ligado || it.pasta || it.cursoAutor || it.cursoEstudo) return { pago: false, precoUsd: 0, meu: false };
  const precoUsd = precoUsdDoItem(it);
  return { pago: precoUsd > 0, precoUsd, meu: m.itens.includes(it.id) };
}
