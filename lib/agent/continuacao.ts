/**
 * lib/agent/continuacao.ts — o ROTEADOR vê a pergunta anterior quando a mensagem é só uma continuação. PURO.
 *
 * O roteador (kNN e modelo) classificava SÓ a última mensagem. "e buscar na internet?", sozinha, parece mesmo um pedido
 * de busca — o que a pessoa perguntou foi "você consegue ler documentos? e buscar na internet?". O mesmo vale pra
 * qualquer elipse: "e meiose?" depois de "o que é mitose?", "e em inglês?", "mas e o segundo?". Uma regra por caso não
 * escala; o que escala é rotear a FRASE INTEIRA que a pessoa quis dizer.
 *
 * Sem chamada de modelo (o roteamento é o caminho quente — #589–#603): a continuação curta é colada na última pergunta
 * do usuário, do jeito que se lê ("você consegue ler documentos e buscar na internet?"). Só o ROTEAMENTO usa isto; o
 * rascunho continua vendo a mensagem original + o histórico de sempre.
 */

const norm = (s: string) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** começo de elipse: "e …", "mas e …", "e se …", "e quanto a …", "também …" */
const INICIO = /^(e|mas e|e se|e quanto|e tambem|tambem|e pra|e para|e no|e na|e em|e o|e a|e os|e as)(\s|$)/;
/** acima disso a mensagem já se sustenta sozinha */
export const MAX_PALAVRAS_CONTINUACAO = 6;
/** quanto da pergunta anterior entra (palavras) — o bastante pro sentido, sem diluir a continuação */
const MAX_PALAVRAS_ANTERIOR = 40;

/** "e aí, beleza?" começa com "e" mas é saudação, não continuação */
const SAUDACAO = /^e (ai|ae|entao|tchau|obrigad[oa]|valeu)(\s|$)/;

export function ehContinuacao(texto: string): boolean {
  const t = norm(texto).replace(/[?!.,;:]/g, " ").replace(/\s+/g, " ").trim();
  if (!t || SAUDACAO.test(t)) return false;
  return t.split(" ").length <= MAX_PALAVRAS_CONTINUACAO && INICIO.test(t);
}

type Msg = { role: string; text: string };

/**
 * O texto que o ROTEADOR deve classificar: a própria mensagem, ou — se for continuação curta e houver uma pergunta
 * anterior do usuário no histórico — "<pergunta anterior> <continuação>". O histórico pode ou não trazer a mensagem
 * atual no fim; ela é pulada.
 */
export function textoParaRotear(texto: string, history?: readonly Msg[] | null): string {
  if (!history?.length || !ehContinuacao(texto)) return texto;
  const atual = norm(texto);
  const anterior = [...history].reverse().find((m) => m.role === "user" && m.text?.trim() && norm(m.text) !== atual);
  if (!anterior) return texto;
  const palavras = anterior.text.trim().split(/\s+/);
  const base = palavras.slice(0, MAX_PALAVRAS_ANTERIOR).join(" ").replace(/[?.!…\s]+$/, "");
  return `${base} ${texto.trim()}`;
}
