"use client";
/**
 * CodigoEmPassos — o bloco ```codigo-passos: o código inteiro à vista e um passo por vez aceso, com a explicação embaixo.
 * As setas do teclado também andam. Validação em lib/chat/codigoPassos.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { colorirCodigo } from "@/lib/chat/codigo";
import { parseCodigoPassos } from "@/lib/chat/codigoPassos";
import { COR } from "./BlocoCodigo";

export default function CodigoEmPassos({ json }: { json: string }) {
  const r = useMemo(() => parseCodigoPassos(json), [json]);
  const [i, setI] = useState(0);
  const caixa = useRef<HTMLPreElement | null>(null);
  const passo = r.ok ? r.spec.passos[Math.min(i, r.spec.passos.length - 1)] : null, de = passo?.de ?? 1;
  // a linha acesa fica à vista sem mexer na página em volta
  useEffect(() => {
    const c = caixa.current, l = c?.querySelector<HTMLElement>(`[data-linha="${de}"]`);
    if (c && l && (l.offsetTop < c.scrollTop || l.offsetTop + l.offsetHeight > c.scrollTop + c.clientHeight)) c.scrollTop = Math.max(0, l.offsetTop - 24);
  }, [de]);
  if (!r.ok || !passo) {
    return (
      <div className="my-2 rounded-xl border border-amber-300/50 bg-amber-50/60 dark:bg-amber-400/[0.07] px-3 py-2 text-[12px] text-amber-800 dark:text-amber-200">
        Não consegui mostrar este código ({r.ok ? "sem passos" : r.erro}).
      </div>
    );
  }
  const { spec } = r, total = spec.passos.length;
  const ir = (n: number) => setI(Math.max(0, Math.min(total - 1, n)));
  const botao = "grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[color-mix(in_srgb,currentColor_35%,transparent)] outline-offset-2 hover:bg-[color-mix(in_srgb,currentColor_10%,transparent)] focus-visible:outline focus-visible:outline-2 disabled:opacity-35";
  return (
    <figure data-codigo-passos className="my-3 w-full max-w-[720px]" onKeyDown={(e) => { if (e.key === "ArrowRight") { e.preventDefault(); ir(i + 1); } else if (e.key === "ArrowLeft") { e.preventDefault(); ir(i - 1); } }}>
      {spec.titulo && <figcaption className="mb-1.5 text-[13.5px] font-semibold">{spec.titulo}</figcaption>}
      <pre ref={caixa} className="relative max-h-[46vh] overflow-auto rounded-xl border border-white/10 bg-[#0b1220] py-3 text-[13px] leading-[1.7] text-slate-100">
        <code className="block min-w-max font-mono">
          {spec.linhas.map((l, n) => {
            const acesa = n + 1 >= passo.de && n + 1 <= passo.ate;
            return (
              <span key={n} data-linha={n + 1} data-acesa={acesa ? "" : undefined} className={`flex pr-4 transition-[opacity,background-color] duration-200 motion-reduce:transition-none ${acesa ? "bg-cyan-400/15" : "opacity-45"}`}>
                <span aria-hidden className={`w-10 shrink-0 select-none pr-3 text-right ${acesa ? "text-cyan-300" : "text-slate-500"}`}>{n + 1}</span>
                <span className="whitespace-pre">{l ? colorirCodigo(l, spec.lang).map((p, k) => (p.tipo === "texto" ? p.t : <span key={k} className={COR[p.tipo]}>{p.t}</span>)) : " "}</span>
              </span>
            );
          })}
        </code>
      </pre>
      <div className="mt-2.5 flex items-start gap-3">
        <button type="button" onClick={() => ir(i - 1)} disabled={i === 0} aria-label="Passo anterior" className={botao}><ArrowLeft className="h-4 w-4" aria-hidden /></button>
        <p aria-live="polite" className="min-h-[3em] min-w-0 flex-1 text-[14px] leading-[1.55]">
          <span className="block text-[12.5px] opacity-70">{passo.de === passo.ate ? `Linha ${passo.de}` : `Linhas ${passo.de} a ${passo.ate}`}, passo {i + 1} de {total}</span>{passo.explica}
        </p>
        <button type="button" onClick={() => ir(i + 1)} disabled={i === total - 1} aria-label="Próximo passo" className={botao}><ArrowRight className="h-4 w-4" aria-hidden /></button>
      </div>
    </figure>
  );
}
