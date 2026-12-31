/**
 * lib/estudo/telaGrande — a ESCALA da sala em telas enormes (components/estudo/estilo: `.z-sala { zoom }` por degraus).
 * O CSS cresce tudo sozinho; quem MEDE a tela por código (a largura da janela, o arraste de um painel, o card que nasce do
 * pedaço do anel) recebe a medida em pixels da tela e precisa dividir pela escala para falar a língua de dentro da sala.
 */
/** a escala em vigor num elemento da sala (1 fora de telas enormes, no servidor e nos testes) */
export function escalaDe(el: Element | null | undefined): number {
  if (!el || typeof window === "undefined" || typeof window.getComputedStyle !== "function") return 1;
  const atual = (el as Element & { currentCSSZoom?: number }).currentCSSZoom;
  if (typeof atual === "number" && atual > 0) return atual;
  let k = 1;
  for (let e: Element | null = el; e; e = e.parentElement) { const z = Number(window.getComputedStyle(e).zoom); if (z > 0) k *= z; }
  return k;
}
/** uma medida da tela (px do navegador) na língua de dentro da sala */
export const naSala = (px: number, escala: number): number => (escala > 0 ? px / escala : px);
