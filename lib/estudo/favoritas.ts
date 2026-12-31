/** PERGUNTAS FAVORITAS DE UM ESTUDO: a pessoa marca as que quer guardar; ficam neste aparelho, por estudo.
 *  A marca vale pela lição e pelo texto da pergunta, então sobrevive a reordenar as lições. */
import type { PerguntaDoBanco } from "./levar";

export type Guarda = { getItem(k: string): string | null; setItem(k: string, v: string): void };
export const MAX_FAVORITAS = 300;
const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const chaveDoEstudo = (titulo: string): string => `zaeon.estudo.favoritas.v1:${norm(titulo).replace(/ /g, "-").slice(0, 80) || "estudo"}`;
/** soma curta e estável (FNV-1a) do texto da pergunta */
export function marcaDa(p: Pick<PerguntaDoBanco, "licaoId" | "q">): string {
  let h = 0x811c9dc5; for (const c of norm(p.q.pergunta)) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${p.licaoId}:${h.toString(36)}`;
}
export function lerFavoritas(g: Guarda, titulo: string): string[] {
  try { const v: unknown = JSON.parse(g.getItem(chaveDoEstudo(titulo)) ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, MAX_FAVORITAS) : []; } catch { return []; }
}
/** marca ou desmarca; devolve a lista nova (a mais antiga sai quando passa do teto) */
export function alternarFavorita(g: Guarda, titulo: string, marca: string): string[] {
  const atual = lerFavoritas(g, titulo), nova = atual.includes(marca) ? atual.filter((m) => m !== marca) : [...atual, marca].slice(-MAX_FAVORITAS);
  try { g.setItem(chaveDoEstudo(titulo), JSON.stringify(nova)); } catch { /* aparelho sem espaço: a marca vale só nesta visita */ }
  return nova;
}
export const soFavoritas = <P extends Pick<PerguntaDoBanco, "licaoId" | "q">>(banco: readonly P[], marcas: readonly string[]): P[] => { const s = new Set(marcas); return banco.filter((p) => s.has(marcaDa(p))); };
