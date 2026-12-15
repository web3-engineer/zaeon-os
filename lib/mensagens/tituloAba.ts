"use client";
/**
 * lib/mensagens/tituloAba.ts — #978 (item 4): com mensagens não lidas, o título da aba ganha "(N) " na frente, como no
 * WhatsApp Web e no Gmail — dá para ver que chegou mensagem com a Zaeon em outra aba. Zerou, o título volta ao normal.
 */
import { useEffect } from "react";

const CONTAGEM = /^\(\d+\+?\) /;

/** o título com a contagem na frente (troca a que já estava; com 0, tira) */
export function tituloComContagem(titulo: string, naoLidas: number): string {
  const base = titulo.replace(CONTAGEM, "");
  return naoLidas > 0 ? `(${naoLidas > 99 ? "99+" : naoLidas}) ${base}` : base;
}

export function useTituloComNaoLidas(naoLidas: number): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    const aplicar = () => {
      const novo = tituloComContagem(document.title, naoLidas);
      if (novo !== document.title) document.title = novo;
    };
    aplicar();
    // o Next troca o <title> ao navegar: põe a contagem de volta
    const el = document.querySelector("title");
    const obs = el ? new MutationObserver(aplicar) : null;
    if (el && obs) obs.observe(el, { childList: true, characterData: true, subtree: true });
    return () => { obs?.disconnect(); document.title = tituloComContagem(document.title, 0); };
  }, [naoLidas]);
}
