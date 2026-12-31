/**
 * NOTAS DE MARGEM (PURO): o que a pessoa escreve ao lado da leitura, cada nota presa à página em que ela estava.
 * Ficam no aparelho (quem guarda é a tela, em localStorage); aqui só a lista: pôr, tirar, ordenar pelo livro, ler o
 * que estava guardado sem confiar nele e escrever em markdown. Nada vai ao servidor.
 */
export type NotaDeMargem = { id: string; pagina: number | null; texto: string; em: string };
export const MAX_NOTAS = 300, MAX_TEXTO = 1200;
export const chaveDasNotas = (obraId: string) => `zaeon:leitura:notas:${obraId}`;

const pg = (p: unknown): number | null => { const n = Number(p); return p !== null && p !== undefined && Number.isInteger(n) && n > 0 && n < 100_000 ? n : null; };
/** na ordem do livro: por página; as sem página no fim; no empate, a mais antiga primeiro */
export function naOrdem(notas: readonly NotaDeMargem[]): NotaDeMargem[] {
  return [...notas].sort((a, b) => (a.pagina ?? Infinity) - (b.pagina ?? Infinity) || a.em.localeCompare(b.em));
}
/** lê o que estava guardado; qualquer coisa fora do formato é descartada */
export function lerNotas(bruto: string | null | undefined): NotaDeMargem[] {
  let v: unknown; try { v = JSON.parse(bruto ?? "[]"); } catch { return []; }
  if (!Array.isArray(v)) return [];
  const vistos = new Set<string>(), out: NotaDeMargem[] = [];
  for (const x of v.slice(0, MAX_NOTAS * 2)) {
    if (!x || typeof x !== "object") continue; const o = x as Record<string, unknown>;
    const texto = typeof o.texto === "string" ? o.texto.trim().slice(0, MAX_TEXTO) : "", id = typeof o.id === "string" ? o.id.slice(0, 60) : "";
    if (!texto || !id || vistos.has(id)) continue; vistos.add(id);
    out.push({ id, pagina: pg(o.pagina), texto, em: typeof o.em === "string" && !Number.isNaN(Date.parse(o.em)) ? o.em : new Date(0).toISOString() });
    if (out.length >= MAX_NOTAS) break;
  }
  return naOrdem(out);
}
/** põe uma nota; texto vazio ou lista cheia devolve a mesma lista */
export function porNota(notas: readonly NotaDeMargem[], texto: string, pagina: number | null | undefined, agora = new Date(), id = `n${agora.getTime().toString(36)}${notas.length.toString(36)}`): NotaDeMargem[] {
  const t = String(texto ?? "").replace(/\s+\n/g, "\n").trim().slice(0, MAX_TEXTO);
  if (!t || notas.length >= MAX_NOTAS || notas.some((n) => n.id === id)) return [...notas];
  return naOrdem([...notas, { id, pagina: pg(pagina), texto: t, em: agora.toISOString() }]);
}
export const tirarNota = (notas: readonly NotaDeMargem[], id: string): NotaDeMargem[] => notas.filter((n) => n.id !== id);
export function resumoDasNotas(notas: readonly NotaDeMargem[]): string {
  if (!notas.length) return "Nenhuma nota ainda."; const paginas = new Set(notas.map((n) => n.pagina).filter((p) => p !== null)).size;
  return `${notas.length} ${notas.length === 1 ? "nota" : "notas"}${paginas ? ` em ${paginas} ${paginas === 1 ? "página" : "páginas"}` : ""}.`;
}
export function notasEmMarkdown(titulo: string, notas: readonly NotaDeMargem[]): string {
  const L = [`# Notas de leitura: ${String(titulo ?? "").trim() || "obra sem título"}`, ""];
  let atual: number | null | undefined;
  for (const n of naOrdem(notas)) {
    if (n.pagina !== atual) { atual = n.pagina; if (L[L.length - 1] !== "") L.push(""); L.push(n.pagina ? `## Página ${n.pagina}` : "## Sem página", ""); }
    L.push(`- ${n.texto.replace(/\n+/g, "\n  ")}`);
  }
  if (!notas.length) L.push("Nenhuma nota ainda.");
  return `${L.join("\n").trim()}\n`;
}
