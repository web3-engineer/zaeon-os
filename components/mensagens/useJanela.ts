"use client";
/**
 * useJanela — #998 PR 2: o teclado das telas que abrem por cima da conversa (arquivos, grupo, quem leu, PDF, foto).
 * Esc fecha só a de cima; o Tab não sai dela; ao abrir o foco entra, ao fechar volta para onde estava.
 */
import { useEffect, useRef, type RefObject } from "react";

const FOCAVEIS = "button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex='-1'])";

export function useJanela(ref: RefObject<HTMLElement>, onFechar: () => void): void {
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const antes = document.activeElement as HTMLElement | null;
    el.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => {
      if ([...document.querySelectorAll('[aria-modal="true"]')].at(-1) !== el) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); fechar.current(); return; }
      if (e.key !== "Tab") return;
      const foco = [...el.querySelectorAll<HTMLElement>(FOCAVEIS)];
      if (!foco.length) { e.preventDefault(); return; }
      const [primeiro, ultimo] = [foco[0]!, foco[foco.length - 1]!];
      const agora = document.activeElement;
      const fora = !el.contains(agora) || agora === el;
      if (e.shiftKey && (agora === primeiro || fora)) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && (agora === ultimo || fora)) { e.preventDefault(); primeiro.focus(); }
    };
    window.addEventListener("keydown", tecla, true);
    return () => {
      window.removeEventListener("keydown", tecla, true);
      if (antes?.isConnected) antes.focus({ preventScroll: true });
    };
  }, [ref]);
}
