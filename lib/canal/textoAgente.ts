/** lib/canal/textoAgente.ts — o markdown do agente antes do ChatMarkdown (***x*** → **x**, sobras de ****). PURO.
 *  Escritório (CoworkingCanal) e Mensagens usam o mesmo. */
export const limparMarkdownDoAgente = (t: string) => t.replace(/\*{3}([^*\n]+?)\*{3}/g, "**$1**").replace(/\*{4,}/g, "");
