/**
 * lib/docs/deckDoChat.ts — O DECK QUE A AGENTE ESCREVE NO CHAT VIRA ARQUIVO (PURO).
 * A skill de slides responde um array JSON ({titulo, conteudo} por slide). Até aqui esse JSON ficava como texto na
 * conversa. `lerDeck` reconhece o formato e devolve os slides no tipo que o escritor de PPTX já usa
 * (lib/estudo/slides): o primeiro vira capa, os demais viram lista com até MAX_PONTOS pontos. Não inventa nada: ponto
 * que passa do limite é cortado e contado em `cortados`.
 */
import { MAX_LETRAS, MAX_PONTOS, MAX_SLIDES, type Slide } from "@/lib/estudo/slides";

export const MIN_SLIDES_DO_DECK = 2, MAX_JSON_DO_DECK = 200_000;
export type Deck = { titulo: string; slides: Slide[]; cortados: number };
const texto = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const pontosDe = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : "")) : typeof v === "string" ? v.split(/\n+/) : [])
  .map((p) => p.replace(/^\s*(?:(?:[-*•]|\d+[.)])\s+)+/, "").replace(/\s+/g, " ").trim()).filter(Boolean);

export function lerDeck(conteudo: string): Deck | null {
  if (typeof conteudo !== "string" || conteudo.length > MAX_JSON_DO_DECK) return null;
  let bruto: unknown;
  try { bruto = JSON.parse(conteudo); } catch { return null; }
  const lista = Array.isArray(bruto) ? bruto : Array.isArray((bruto as { slides?: unknown })?.slides) ? (bruto as { slides: unknown[] }).slides : null;
  if (!lista || lista.length < MIN_SLIDES_DO_DECK) return null;
  const slides: Slide[] = []; let cortados = Math.max(0, lista.length - MAX_SLIDES);
  for (const item of lista.slice(0, MAX_SLIDES)) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const o = item as Record<string, unknown>, titulo = texto(o.titulo ?? o.title, MAX_LETRAS);
    if (!titulo) return null; // todo slide do formato tem título: sem ele não é um deck
    const todos = pontosDe(o.conteudo ?? o.content ?? o.pontos);
    cortados += Math.max(0, todos.length - MAX_PONTOS);
    const pontos = todos.slice(0, MAX_PONTOS).map((p) => p.slice(0, MAX_LETRAS));
    slides.push(slides.length === 0 ? { tipo: "capa", titulo, sub: pontos[0], pontos: [] } : { tipo: "lista", titulo, pontos });
  }
  return { titulo: slides[0].titulo, slides, cortados };
}
