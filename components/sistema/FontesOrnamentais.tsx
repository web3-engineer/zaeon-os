"use client";

import { useEffect } from "react";

/** as duas fontes de enfeite do laboratório (.font-ornament e .cursive em app/globals.css) */
const FOLHAS = [
  "https://fonts.googleapis.com/css2?family=Cedarville+Cursive&display=swap",
  "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&display=swap",
];

/**
 * Entram DEPOIS da página pronta. Eram `@import` no topo do globals.css: o navegador não pintava NADA, em nenhuma
 * página, até o Google responder às duas — por fontes que só o caderno e o mural usam.
 */
export function FontesOrnamentais() {
  useEffect(() => {
    const por = () => {
      for (const href of FOLHAS) {
        if (document.querySelector(`link[href="${href}"]`)) continue;
        const l = document.createElement("link");
        l.rel = "stylesheet";
        l.href = href;
        document.head.appendChild(l);
      }
    };
    if (document.readyState === "complete") { por(); return; }
    window.addEventListener("load", por, { once: true });
    return () => window.removeEventListener("load", por);
  }, []);
  return null;
}
