/**
 * PLANO EDITADO PELA PESSOA (PURO). "O que você faria?" mostra os passos que o agente seguiria; aqui a pessoa muda esses
 * passos (tira, troca a ordem, escreve outro) e o plano dela vai escrito no próprio pedido. É orientação em texto, lida
 * pelo modelo junto do pedido: não trava as ferramentas nem garante a ordem, e por isso o pedido pede que a resposta
 * diga qual passo não pôde ser feito.
 */
export const MAX_PASSOS = 10, MAX_LETRAS_PASSO = 200;
export const MARCA_DO_PLANO = "Siga este plano, nesta ordem, e diga no fim se algum passo não pôde ser feito:";

/** o texto da caixa (um passo por linha) em passos limpos: sem numeração ou marcador, sem linha vazia, sem repetidos seguidos */
export function lerPlanoEditado(texto: string): string[] {
  const passos: string[] = [];
  for (const bruta of String(texto ?? "").split("\n")) {
    const l = bruta.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/^\s*(?:\d{1,2}\s*[.)\-:]|[-*•])\s*/, "").replace(/\s+/g, " ").trim().slice(0, MAX_LETRAS_PASSO).trim();
    if (!l || passos[passos.length - 1]?.toLowerCase() === l.toLowerCase()) continue;
    passos.push(l); if (passos.length >= MAX_PASSOS) break;
  }
  return passos;
}
export const planoEmTexto = (passos: readonly string[]): string => passos.map((p, i) => `${i + 1}. ${p}`).join("\n");

/** o pedido sem um plano que já tivesse sido posto nele (para pôr outro no lugar, em vez de empilhar) */
export function semPlano(pedido: string): string {
  const i = String(pedido ?? "").indexOf(MARCA_DO_PLANO);
  return (i < 0 ? String(pedido ?? "") : String(pedido).slice(0, i)).trim();
}
/** o pedido com o plano da pessoa escrito embaixo; sem passos, devolve o pedido como estava */
export function pedidoComPlano(pedido: string, passos: readonly string[]): string {
  const base = semPlano(pedido), limpos = lerPlanoEditado(passos.join("\n"));
  return limpos.length && base ? `${base}\n\n${MARCA_DO_PLANO}\n${planoEmTexto(limpos)}` : base;
}
/** a pessoa mudou alguma coisa em relação ao que o agente propôs? */
export const planoMudou = (proposto: readonly string[], editado: string): boolean => JSON.stringify(lerPlanoEditado(proposto.join("\n"))) !== JSON.stringify(lerPlanoEditado(editado));
