"use client";
/**
 * #917 · useSeguirAncora — mede de novo o pop-up (e a lista pequena) quando o botão Perfil muda de lugar.
 * Antes só media no resize e no scroll da JANELA: abrir ou fechar a barra lateral muda o tamanho do botão, não o da
 * janela, e o pop-up ficava parado longe do ícone (achado no reteste do #914, 04/12).
 * Agora: ResizeObserver no botão + as transições da página (a barra anima a largura); durante SEGUIR_MS depois de
 * cada mudança, mede a cada quadro, para o pop-up deslizar junto (a transição de top/left fica no CSS do pop-up).
 */
import { useLayoutEffect } from "react";

export const SEGUIR_MS = 450;

export function useSeguirAncora(ancora: HTMLElement | null, ativo: boolean, medir: () => void): void {
  useLayoutEffect(() => {
    if (!ativo) return;
    medir();
    let quadro = 0;
    let ate = 0;
    const agora = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
    const seguir = () => {
      medir();
      if (agora() < ate) quadro = requestAnimationFrame(seguir);
    };
    const animar = () => {
      ate = agora() + SEGUIR_MS;
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(seguir);
    };
    const ro = ancora && typeof ResizeObserver !== "undefined" ? new ResizeObserver(animar) : null;
    if (ro && ancora) ro.observe(ancora);
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    document.addEventListener("transitionrun", animar, true);
    document.addEventListener("transitionend", medir, true);
    return () => {
      cancelAnimationFrame(quadro);
      ro?.disconnect();
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
      document.removeEventListener("transitionrun", animar, true);
      document.removeEventListener("transitionend", medir, true);
    };
  }, [ancora, ativo, medir]);
}
