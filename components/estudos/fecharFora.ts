"use client";
import { useEffect, type RefObject } from "react";

/** fecha um menu ao clicar fora dele ou ao apertar Esc (#901 itens 12 e 16).
 *  Escuta na fase de CAPTURA: o quadro e os cards param a propagação do pointerdown (pra arrastar), e sem a captura
 *  um clique num card não fecharia o menu. */
export function useFecharFora(ref: RefObject<HTMLElement>, aberto: boolean, fechar: () => void) {
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) fechar(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") fechar(); };
    document.addEventListener("pointerdown", fora, true);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", fora, true); document.removeEventListener("keydown", esc); };
  }, [ref, aberto, fechar]);
}
