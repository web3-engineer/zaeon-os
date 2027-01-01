/**
 * ORÇAMENTO DAS LEMBRANÇAS (PURO): as memórias chegam em ordem de relevância; aqui elas entram até encher um teto de
 * letras, para uma lembrança comprida não ocupar o lugar de três curtas nem inchar o pedido ao modelo. A primeira
 * sempre entra (cortada numa frase, se for maior que o teto sozinha); as demais entram inteiras ou ficam de fora.
 */
export const ORCAMENTO_DO_DESPERTAR = 3000, ORCAMENTO_DA_BUSCA = 6000, MIN_DO_CORTE = 200;

export type ComTexto = { text: string };
export type Orcado<T> = { dentro: T[]; deFora: number; letras: number };

/** corta no fim da última frase que cabe; sem frase inteira, na última palavra */
export function cortarNaFrase(texto: string, max: number): string {
  const t = texto.trim();
  if (t.length <= max) return t;
  const pedaco = t.slice(0, Math.max(1, max - 1));
  const fim = Math.max(pedaco.lastIndexOf(". "), pedaco.lastIndexOf("! "), pedaco.lastIndexOf("? "), pedaco.lastIndexOf("\n"));
  if (fim >= Math.min(MIN_DO_CORTE, max / 2)) return pedaco.slice(0, fim + 1).trim();
  const palavra = pedaco.lastIndexOf(" ");
  return `${(palavra > 0 ? pedaco.slice(0, palavra) : pedaco).trim()}…`;
}

export function caberNoOrcamento<T extends ComTexto>(hits: readonly T[], max: number): Orcado<T> {
  const dentro: T[] = []; let letras = 0, deFora = 0;
  for (const h of hits) {
    const texto = (h.text ?? "").trim();
    if (!texto) continue;
    if (!dentro.length && texto.length > max) { const c = cortarNaFrase(texto, max); dentro.push({ ...h, text: c }); letras += c.length; continue; }
    if (letras + texto.length <= max) { dentro.push(h); letras += texto.length; } else deFora++;
  }
  return { dentro, deFora, letras };
}
