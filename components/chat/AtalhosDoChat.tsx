"use client";
/** Os atalhos de teclado do chat: escuta as teclas e mostra a lista, fechada numa linha dos Ajustes ("?" abre).
 *  Só entram na lista os atalhos que esta sala sabe atender (os que vieram em `acoes`). */
import { useEffect, useRef, useState } from "react";
import { ATALHOS, acaoDaTecla, ehCampoDeTexto, teclasDe, type AcaoDoAtalho } from "@/lib/chat/atalhos";

export function AtalhosDoChat({ acoes }: { acoes: Partial<Record<Exclude<AcaoDoAtalho, "ajuda">, () => void>> }) {
  const caixa = useRef<HTMLDetailsElement>(null);
  const atual = useRef(acoes); atual.current = acoes;
  const [mac, setMac] = useState(false);
  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
    const on = (e: KeyboardEvent) => {
      const acao = acaoDaTecla(e, ehCampoDeTexto(document.activeElement as HTMLElement | null));
      if (!acao) return;
      if (acao === "ajuda") {
        const d = caixa.current; if (!d) return;
        for (let p = d.parentElement; p; p = p.parentElement) if (p instanceof HTMLDetailsElement) p.open = true;
        d.open = true; d.querySelector("summary")?.focus(); d.scrollIntoView?.({ block: "nearest" }); e.preventDefault(); return;
      }
      const f = atual.current[acao]; if (!f) return;
      e.preventDefault(); f();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  const lista = ATALHOS.filter((a) => a.acao === "ajuda" || acoes[a.acao]);
  return (
    <details ref={caixa} className="basis-full">
      <summary className="w-fit cursor-pointer select-none rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Atalhos do teclado</summary>
      <dl className="mt-1.5 grid w-fit grid-cols-[auto_auto] gap-x-4 gap-y-1">
        {lista.map((a) => (<div key={a.acao} className="contents"><dt><kbd className="rounded border border-slate-300 px-1.5 py-0.5 font-sans dark:border-white/20">{teclasDe(a, mac)}</kbd></dt><dd>{a.oQueFaz}</dd></div>))}
      </dl>
    </details>
  );
}
