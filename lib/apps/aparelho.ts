/** Em que aparelho a pessoa está, pelo que o navegador declara. Só serve para destacar o cartão certo na seção App. */
export type Aparelho = "windows" | "android" | "iphone";

/** PURO. `toques` = navigator.maxTouchPoints: o iPad se apresenta como Mac, e o que o separa de um Mac é a tela de toque. */
export function aparelhoDe(agente: string, toques = 0): Aparelho | null {
  if (/Android/i.test(agente)) return "android";
  if (/iPhone|iPad|iPod/i.test(agente) || (/Macintosh/i.test(agente) && toques > 1)) return "iphone";
  // "Windows Phone" trazia "Android" no nome em alguns aparelhos e já caiu no caso de cima; o que sobra é computador
  if (/Windows NT/i.test(agente)) return "windows";
  return null;
}
