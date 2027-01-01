/**
 * BUSCA NAS MENSAGENS (PURO): a busca da barra de conversas olhava só o título. Aqui ela olha também o texto das
 * mensagens que o aparelho guarda de cada conversa (lib/chat/threads: as últimas 60), sem acento e sem diferença de
 * maiúscula, e devolve o trecho onde achou. Não vai ao servidor: conversa nunca aberta neste aparelho não tem texto
 * guardado aqui e só é achada pelo título.
 */
export const MIN_TERMO = 3, RAIO = 34, MAX_TEXTO_POR_MENSAGEM = 20_000;
/** minúsculas e sem acento, mantendo o MESMO comprimento do original (para o índice achado valer nos dois) */
export function semAcento(s: string): string {
  let o = "";
  for (const c of s) { const n = c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); o += n.length === c.length ? n : c.toLowerCase().length === c.length ? c.toLowerCase() : c; }
  return o;
}
export const casaTitulo = (titulo: string, termo: string): boolean => { const t = semAcento(termo.trim()); return !!t && semAcento(titulo).includes(t); };
export type Achado = { trecho: string; de: "voce" | "resposta"; vezes: number };
type Msg = { role?: unknown; text?: unknown };
const limpa = (s: string) => s.replace(/\s+/g, " ");
/** o pedaço do texto em volta do achado, com reticências onde cortou, sem quebrar palavra quando dá */
export function trechoEmVolta(texto: string, inicio: number, tamanho: number, raio = RAIO): string {
  let a = Math.max(0, inicio - raio), b = Math.min(texto.length, inicio + tamanho + raio);
  if (a > 0) { const e = texto.indexOf(" ", a); if (e >= 0 && e < inicio) a = e + 1; }
  if (b < texto.length) { const e = texto.lastIndexOf(" ", b); if (e > inicio + tamanho) b = e; }
  return `${a > 0 ? "…" : ""}${texto.slice(a, b).trim()}${b < texto.length ? "…" : ""}`;
}
/** a mensagem mais recente que tem o termo dá o trecho; `vezes` conta em quantas mensagens ele aparece */
export function acharNaConversa(mensagens: readonly Msg[], termo: string): Achado | null {
  const t = semAcento(termo.trim()); if (t.length < MIN_TERMO) return null;
  let achado: Achado | null = null, vezes = 0;
  for (let i = mensagens.length - 1; i >= 0; i--) {
    const m = mensagens[i]; if (!m || typeof m.text !== "string" || !m.text) continue;
    const texto = limpa(m.text.slice(0, MAX_TEXTO_POR_MENSAGEM)), em = semAcento(texto).indexOf(t); if (em < 0) continue;
    vezes++; if (!achado) achado = { trecho: trechoEmVolta(texto, em, t.length), de: m.role === "user" ? "voce" : "resposta", vezes: 0 };
  }
  return achado ? { ...achado, vezes } : null;
}
/** para cada conversa cujo texto guardado tem o termo: o trecho. Quem lê as mensagens é quem chama (o armazém é da sala). */
export function acharNasConversas(ids: readonly string[], termo: string, mensagensDe: (id: string) => readonly Msg[]): Map<string, Achado> {
  const o = new Map<string, Achado>(); if (semAcento(termo.trim()).length < MIN_TERMO) return o;
  for (const id of ids) { let ms: readonly Msg[] = []; try { ms = mensagensDe(id) ?? []; } catch { ms = []; } const a = Array.isArray(ms) ? acharNaConversa(ms, termo) : null; if (a) o.set(id, a); }
  return o;
}
export const rotuloDoAchado = (a: Achado): string => `${a.de === "voce" ? "Você" : "Resposta"}: ${a.trecho}${a.vezes > 1 ? ` (em ${a.vezes} mensagens)` : ""}`;
