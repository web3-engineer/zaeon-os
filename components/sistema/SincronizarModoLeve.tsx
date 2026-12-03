"use client";

import { useEffect, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { useModoLeve } from "@/lib/ui/useModoLeve";

/**
 * Sincroniza `html[data-modo-leve="1"]` com o estado global do Modo Leve e envolve
 * a árvore em `<MotionConfig reducedMotion={ativo ? "always" : "user"}>`.
 */
export function SincronizarModoLeve({ children }: { children: ReactNode }) {
  const ativo = useModoLeve();

  useEffect(() => {
    const raiz = document.documentElement;
    if (ativo) raiz.dataset.modoLeve = "1";
    else delete raiz.dataset.modoLeve;
    return () => {
      delete raiz.dataset.modoLeve;
    };
  }, [ativo]);

  return <MotionConfig reducedMotion={ativo ? "always" : "user"}>{children}</MotionConfig>;
}
