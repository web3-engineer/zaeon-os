/**
 * lib/mercado/catalogoPago.ts — o CATÁLOGO PAGO do marketplace na devnet (pedido do dono, 29/11/2026: "apenas 7
 * gratuitos, nenhum some, todos os outros pagos em devnet"). PURO — o navegador mostra o preço com isto e o SERVIDOR
 * cobra com isto (itemPagoDe: o preço nunca vem do navegador).
 *   - grátis: Octa Code, Eiffel, Noether, os 4 primeiros projetos da forja e a trilha Solana Basics (a porta de
 *     entrada pro selo de autor verificado — pedido do dono, 29/11);
 *   - o resto (agentes, cursos, trilhas, skills, estudos de exemplo, cards do admin) pela RARIDADE, de US$ 5 a 20,
 *     pago 100% pro tesouro da Zaeon (não tem autor) — o curso de AUTOR tem o preço dele (lib/mercado/cursoAutor).
 * Só vale com o marketplace ligado (mercadoCompleto); desligado, a vitrine fica como antes.
 */
import { CATALOGO, type ItemVitrine } from "@/lib/estudos/vitrine";

export const GRATIS_NO_MERCADO: ReadonlySet<string> = new Set([
  "octa-code", "eiffel-cad", "noether-matematica",
  "forja:lista-de-tarefas", "forja:app-de-clima", "forja:calculadora", "forja:quiz",
  "forja:solana-basico",
]);

export const PRECO_POR_RARIDADE: Readonly<Record<ItemVitrine["raridade"], number>> = { comum: 5, rara: 9, epica: 14, lendaria: 20 };

/** o preço em US$ do item no marketplace (0 = grátis) */
export function precoUsdDoItem(it: Pick<ItemVitrine, "id" | "raridade">): number {
  if (GRATIS_NO_MERCADO.has(it.id)) return 0;
  return PRECO_POR_RARIDADE[it.raridade] ?? PRECO_POR_RARIDADE.comum;
}

/** o item PAGO pelo id (catálogo embutido + os que o servidor junta: trilhas, skills, cards do admin); grátis → null */
export function itemPagoDe(id: string, extras: readonly ItemVitrine[] = []): { id: string; titulo: string; precoUsd: number } | null {
  const it = [...extras, ...CATALOGO].find((i) => i.id === id);
  if (!it) return null;
  const precoUsd = precoUsdDoItem(it);
  return precoUsd > 0 ? { id: it.id, titulo: it.titulo, precoUsd } : null;
}
