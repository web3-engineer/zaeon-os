/**
 * FONTES EM PAUSA: a pessoa escolhe, documento a documento, o que da base dela a Aura pode consultar agora, sem
 * apagar nada. A escolha mora no navegador (por conta, no armazém do chat), vai junto do pedido e o servidor tira
 * os trechos desses documentos ANTES de montar o contexto. Não mexe na base: tirar da pausa devolve tudo.
 */
export const CHAVE_FONTES_EM_PAUSA = "zaeon:rag:fontes-em-pausa";
export const MAX_FONTES_EM_PAUSA = 50;
type Armazem = Pick<Storage, "getItem" | "setItem">;

/** valida o que veio de fora (navegador ou corpo do pedido): só ids curtos, sem repetição, com teto */
export function lerFontesEmPausa(cru: unknown): string[] {
  if (!Array.isArray(cru)) return [];
  const ids = cru.filter((x): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(x));
  return [...new Set(ids)].slice(0, MAX_FONTES_EM_PAUSA);
}
export function pausadasNoArmazem(a: Armazem): string[] {
  try { return lerFontesEmPausa(JSON.parse(a.getItem(CHAVE_FONTES_EM_PAUSA) ?? "[]")); } catch { return []; }
}
/** põe ou tira um documento da pausa; devolve a lista nova (no teto, pausar mais um não faz nada) */
export function alternarPausa(a: Armazem, id: string): string[] {
  const atual = pausadasNoArmazem(a);
  const nova = atual.includes(id) ? atual.filter((x) => x !== id) : lerFontesEmPausa([...atual, id]);
  try { a.setItem(CHAVE_FONTES_EM_PAUSA, JSON.stringify(nova)); } catch { /* armazém cheio ou bloqueado: vale só nesta tela */ }
  return nova;
}
/** esquece ids que não existem mais na base (documento removido) */
export function soAsQueExistem(pausadas: readonly string[], existentes: readonly string[]): string[] {
  const tem = new Set(existentes);
  return pausadas.filter((id) => tem.has(id));
}
/** tira os trechos (ou documentos) em pausa */
export function semPausadas<T>(itens: readonly T[], pausadas: readonly string[] | undefined, idDe: (t: T) => string): T[] {
  if (!pausadas?.length) return [...itens];
  const fora = new Set(pausadas);
  return itens.filter((t) => !fora.has(idDe(t)));
}
