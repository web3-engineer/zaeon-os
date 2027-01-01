/**
 * FILA DE ENVIO DO CHAT (PURO). Enquanto uma resposta ainda está saindo, a pessoa pode escrever a próxima mensagem e
 * deixá-la esperando: ela sai sozinha quando a resposta terminar, uma por vez, na ordem. A fila é curta de propósito
 * (cada mensagem é um pedido pago ao modelo) e para sozinha quando a resposta anterior falhou ou quando a caixa de
 * mensagem voltou a ter texto (a pergunta devolvida por falta de rede, por exemplo): aí a decisão é da pessoa.
 */
export const MAX_FILA = 3, MAX_LETRAS_NA_FILA = 8000;
export type ItemDaFila = { id: string; texto: string };
export type Entrada = { fila: ItemDaFila[]; entrou: boolean; motivo?: "vazio" | "cheia" | "repetida" | "longa" };

const igual = (a: string, b: string) => a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();

/** põe uma mensagem no fim da fila; recusa vazia, longa demais, repetida da última e fila cheia */
export function entrarNaFila(fila: readonly ItemDaFila[], texto: string, id: string): Entrada {
  const t = texto.trim(), atual = [...fila];
  if (!t) return { fila: atual, entrou: false, motivo: "vazio" };
  if (t.length > MAX_LETRAS_NA_FILA) return { fila: atual, entrou: false, motivo: "longa" };
  if (atual.length >= MAX_FILA) return { fila: atual, entrou: false, motivo: "cheia" };
  if (atual.length && igual(atual[atual.length - 1]!.texto, t)) return { fila: atual, entrou: false, motivo: "repetida" };
  return { fila: [...atual, { id, texto: t }], entrou: true };
}
export const tirarDaFila = (fila: readonly ItemDaFila[], id: string): ItemDaFila[] => fila.filter((i) => i.id !== id);
/** as mensagens da fila de volta num texto só, para a caixa de mensagem (trocar de conversa, esvaziar a fila) */
export const filaEmTexto = (fila: readonly ItemDaFila[]): string => fila.map((i) => i.texto).join("\n\n");

export const MOTIVO_EM_PALAVRAS: Record<NonNullable<Entrada["motivo"]>, string> = {
  vazio: "", cheia: `A fila já tem ${MAX_FILA} mensagens. Espere uma sair ou tire alguma.`, repetida: "Essa mensagem já é a última da fila.", longa: "Essa mensagem é longa demais para a fila. Mande quando a resposta terminar.",
};

const FALHA = /^\s*Não consegui responder agora/;
/**
 * A próxima da fila pode sair agora? Só com o chat parado, a caixa de mensagem vazia e a última resposta inteira:
 * depois de uma falha, ou com texto na caixa (a pergunta que voltou), a fila espera a pessoa.
 */
export function podeEscoar(o: { enviando: boolean; caixa: string; ultima?: { role: string; text?: string } | null; fila: readonly ItemDaFila[] }): boolean {
  if (o.enviando || !o.fila.length || o.caixa.trim()) return false;
  if (!o.ultima || o.ultima.role !== "assistant") return false;
  return !FALHA.test(o.ultima.text ?? "");
}
