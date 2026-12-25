/**
 * lib/anatomia/pedacos — a geometria do atlas vem em 15 pedaços (33 MB). Uma estrutura isolada usa poucos deles (o crânio,
 * 4), então o card da lição e o do chat baixam só os dela. `criarCofre` guarda os últimos pedaços já descomprimidos: abrir
 * em tela cheia a peça que já está no card não baixa nada de novo.
 */
import type { Atlas, Parte } from "@/lib/anatomia/atlas";

/** PURO: quais pedaços têm as peças pedidas (sem repetir, em ordem) */
export function pedacosDasPecas(partes: readonly Pick<Parte, "id" | "chunk">[], ids: readonly string[]): number[] {
  const quer = new Set(ids);
  return [...new Set(partes.filter((p) => quer.has(p.id)).map((p) => p.chunk))].sort((a, b) => a - b);
}

/** guarda até `max` resultados (sai o usado há mais tempo); o que falhou não fica guardado */
export function criarCofre<V>(max: number) {
  const itens = new Map<string, Promise<V>>();
  return (chave: string, buscar: () => Promise<V>): Promise<V> => {
    const tem = itens.get(chave);
    if (tem) { itens.delete(chave); itens.set(chave, tem); return tem; }
    const nova = buscar();
    itens.set(chave, nova);
    nova.catch(() => { if (itens.get(chave) === nova) itens.delete(chave); });
    while (itens.size > max) itens.delete(itens.keys().next().value!);
    return nova;
  };
}

let atlas: Promise<Atlas> | null = null;
/** o índice do atlas (1,3 MB), uma vez por página */
export function pegarAtlas(): Promise<Atlas> {
  atlas ??= fetch("/models/atlas.json").then((r) => (r.ok ? (r.json() as Promise<Atlas>) : Promise.reject(new Error(`HTTP ${r.status}`)))).catch((e) => { atlas = null; throw e; });
  return atlas;
}

/** PURO: quanto uma peça se afasta do centro da estrutura (t de 0 a 1): todas abrem juntas, como um quebra-cabeça */
export function afastar(peca: readonly [number, number, number], centro: readonly [number, number, number], t: number): [number, number, number] {
  const k = Math.max(0, Math.min(1, t)) * 1.15;
  return [(peca[0] - centro[0]) * k, (peca[1] - centro[1]) * k, (peca[2] - centro[2]) * k];
}
