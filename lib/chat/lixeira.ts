/** LIXEIRA DAS CONVERSAS: apagar uma conversa guarda uma cópia aqui, no navegador da pessoa, por 30 dias.
 *  Dá para trazer de volta (a tela regrava no servidor) ou apagar de vez. Passado o prazo, some sozinha.
 *  Mora no mesmo armazém da conta que as conversas, então não vaza entre contas no mesmo aparelho. */
import type { Armazem, Escopo, Thread } from "./threads";

export const DIAS_NA_LIXEIRA = 30;
export const MAX_NA_LIXEIRA = 20;
/** teto de letras guardadas, para não estourar o armazenamento do navegador */
export const MAX_LETRAS = 600_000;
export type NaLixeira<M = unknown> = { thread: Thread; mensagens: M[]; apagadaEm: number };

const chave = (e: Escopo) => `${e.prefixo}lixeira.v1`;
const DIA = 86_400_000;
function ler<M>(a: Armazem, e: Escopo): NaLixeira<M>[] {
  try { const v = JSON.parse(a.getItem(chave(e)) || "[]"); return Array.isArray(v) ? v.filter((x) => x && typeof x.thread?.id === "string" && Array.isArray(x.mensagens) && typeof x.apagadaEm === "number") : []; } catch { return []; }
}
function gravar(a: Armazem, e: Escopo, itens: NaLixeira[]): boolean {
  try { itens.length ? a.setItem(chave(e), JSON.stringify(itens)) : a.removeItem(chave(e)); return true; } catch { return false; }
}
/** tira as vencidas, as que passam da conta e as mais antigas enquanto o total não couber */
export function enxugar<M>(itens: readonly NaLixeira<M>[], agora: number): NaLixeira<M>[] {
  const vivas = itens.filter((i) => agora - i.apagadaEm < DIAS_NA_LIXEIRA * DIA).sort((x, y) => y.apagadaEm - x.apagadaEm).slice(0, MAX_NA_LIXEIRA);
  let letras = 0; const out: NaLixeira<M>[] = [];
  for (const i of vivas) { letras += JSON.stringify(i.mensagens).length; if (out.length && letras > MAX_LETRAS) break; out.push(i); }
  return out;
}
export function listarLixeira<M = unknown>(a: Armazem, e: Escopo, agora: number = Date.now()): NaLixeira<M>[] {
  const todas = ler<M>(a, e), vivas = enxugar(todas, agora);
  if (vivas.length !== todas.length) gravar(a, e, vivas);
  return vivas;
}
/** conversa vazia não vai para a lixeira. Devolve false se não coube guardar (a conversa é apagada do mesmo jeito). */
export function jogarNaLixeira<M>(a: Armazem, e: Escopo, thread: Thread, mensagens: readonly M[], agora: number = Date.now()): boolean {
  if (!mensagens.length) return false;
  const resto = ler(a, e).filter((i) => i.thread.id !== thread.id);
  const novas = enxugar([{ thread, mensagens: [...mensagens], apagadaEm: agora }, ...resto], agora);
  if (gravar(a, e, novas)) return true;
  // armazenamento cheio: tenta só com esta
  return gravar(a, e, [{ thread, mensagens: [...mensagens], apagadaEm: agora }]);
}
/** tira da lixeira e devolve, para a tela pôr de volta na lista */
export function tirarDaLixeira<M = unknown>(a: Armazem, e: Escopo, id: string, agora: number = Date.now()): NaLixeira<M> | null {
  const itens = listarLixeira<M>(a, e, agora), achada = itens.find((i) => i.thread.id === id) ?? null;
  if (achada) gravar(a, e, itens.filter((i) => i.thread.id !== id));
  return achada;
}
export const esvaziarLixeira = (a: Armazem, e: Escopo): void => { gravar(a, e, []); };
export const diasQueRestam = (i: Pick<NaLixeira, "apagadaEm">, agora: number = Date.now()): number => Math.max(0, Math.ceil((i.apagadaEm + DIAS_NA_LIXEIRA * DIA - agora) / DIA));
