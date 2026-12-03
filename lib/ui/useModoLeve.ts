"use client";

import { useSyncExternalStore } from "react";
import {
  EVT_MODO_LEVE,
  PREF_MODO_LEVE,
  lerConexaoNavegador,
  modoLeveAtivo,
} from "./modoLeve";

const Q_REDUZIDO = "(prefers-reduced-motion: reduce)";

function assinar(aoMudar: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const aoStorage = (e: StorageEvent) => {
    if (e.key === PREF_MODO_LEVE || e.key === null) aoMudar();
  };
  const mq = typeof window.matchMedia === "function" ? window.matchMedia(Q_REDUZIDO) : null;
  const conn = lerConexaoNavegador();

  window.addEventListener(EVT_MODO_LEVE, aoMudar);
  window.addEventListener("storage", aoStorage);
  mq?.addEventListener?.("change", aoMudar);
  conn?.addEventListener?.("change", aoMudar);

  return () => {
    window.removeEventListener(EVT_MODO_LEVE, aoMudar);
    window.removeEventListener("storage", aoStorage);
    mq?.removeEventListener?.("change", aoMudar);
    conn?.removeEventListener?.("change", aoMudar);
  };
}

const getSnapshot = () => modoLeveAtivo();
const getServerSnapshot = () => false;

/** Retorna se o Modo Leve global está ativo (false no SSR para evitar erro de hidratação). */
export function useModoLeve(): boolean {
  return useSyncExternalStore(assinar, getSnapshot, getServerSnapshot);
}
