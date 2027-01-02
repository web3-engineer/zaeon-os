"use client";

import { useSyncExternalStore } from "react";

const CONSULTA = "(prefers-reduced-motion: reduce)";
const assinar = (avisar: () => void) => {
  const m = window.matchMedia?.(CONSULTA);
  m?.addEventListener("change", avisar);
  return () => m?.removeEventListener("change", avisar);
};

/** "Reduzir movimento" do sistema, ao vivo: quem anima refaz o efeito quando a pessoa liga ou desliga. */
export function useReduzMovimento(): boolean {
  return useSyncExternalStore(assinar, () => !!window.matchMedia?.(CONSULTA).matches, () => false);
}
