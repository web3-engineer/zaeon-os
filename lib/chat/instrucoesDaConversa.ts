/**
 * INSTRUÇÕES SÓ DESTA CONVERSA (PURO). As "suas instruções" dos ajustes valem para toda conversa do aparelho; aqui cada
 * conversa guarda as dela (um projeto pede respostas em inglês, outro pede passo a passo), e na hora de mandar as duas
 * viram um texto só, com as da conversa na frente. Fica no aparelho, como os outros ajustes; nada vai ao servidor além
 * do texto que já ia junto com o pedido.
 */
import { MAX_INSTRUCOES, limparInstrucoes, type Preferencias } from "@/lib/agent/preferenciasDoTurno";

export const CHAVE_INSTRUCOES_DA_CONVERSA = "zaeon:chat:instrucoes-por-conversa";
export const MAX_DA_CONVERSA = 300, MAX_CONVERSAS_GUARDADAS = 200;
type Guarda = Pick<Storage, "getItem" | "setItem">;
type Item = { t: string; em: number };

export const limparDaConversa = (v: unknown): string => limparInstrucoes(v).slice(0, MAX_DA_CONVERSA).trim();

/** o que está guardado, já limpo; qualquer coisa fora do formato é ignorada */
export function lerGuardadas(bruto: string | null): Record<string, Item> {
  let o: unknown; try { o = JSON.parse(bruto ?? "null"); } catch { return {}; }
  if (!o || typeof o !== "object" || Array.isArray(o)) return {};
  const fora: Record<string, Item> = {};
  for (const [id, v] of Object.entries(o as Record<string, unknown>)) {
    if (!id || id.length > 120 || !v || typeof v !== "object") continue;
    const t = limparDaConversa((v as Item).t), em = Number((v as Item).em);
    if (t) fora[id] = { t, em: Number.isFinite(em) ? em : 0 };
  }
  return fora;
}
export const instrucoesDaConversa = (guarda: Guarda, id: string | null | undefined): string => (id ? lerGuardadas(guarda.getItem(CHAVE_INSTRUCOES_DA_CONVERSA))[id]?.t ?? "" : "");

/** guarda (ou, com texto vazio, esquece) as instruções de uma conversa; passado o teto, saem as mexidas há mais tempo */
export function gravarInstrucoesDaConversa(guarda: Guarda, id: string, texto: string, agora: number = Date.now()): void {
  if (!id) return;
  const todas = lerGuardadas(guarda.getItem(CHAVE_INSTRUCOES_DA_CONVERSA)), t = limparDaConversa(texto);
  if (t) todas[id] = { t, em: agora }; else delete todas[id];
  const ficam = Object.entries(todas).sort((a, b) => b[1].em - a[1].em).slice(0, MAX_CONVERSAS_GUARDADAS);
  guarda.setItem(CHAVE_INSTRUCOES_DA_CONVERSA, JSON.stringify(Object.fromEntries(ficam)));
}

/** as duas num texto só, dentro do teto que o servidor aceita: as da conversa inteiras na frente, as gerais no que sobrar */
export function juntarInstrucoes(gerais: string | undefined, daConversa: string | undefined): string {
  const c = limparDaConversa(daConversa), g = limparInstrucoes(gerais);
  if (!c) return g;
  const cabeca = `Só nesta conversa: ${c}`;
  if (!g) return cabeca;
  const sobra = MAX_INSTRUCOES - cabeca.length - "\nEm toda conversa: ".length;
  return sobra < 20 ? cabeca : `${cabeca}\nEm toda conversa: ${g.slice(0, sobra).trimEnd()}`;
}
/** os ajustes que vão junto com o pedido desta conversa */
export function comAsDaConversa(p: Preferencias, daConversa: string | undefined): Preferencias {
  const junto = juntarInstrucoes(p.instrucoes, daConversa);
  if (!limparDaConversa(daConversa)) return p;
  return { ...p, instrucoes: junto };
}
