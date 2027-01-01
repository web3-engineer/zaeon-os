"use client";
/** A troca de uma sugestão de reescrita, palavra a palavra e no lugar: o que sai riscado, o que entra marcado. Fechado por padrão. */
import { useMemo } from "react";
import { comContextoCurto, diffDePalavras } from "@/lib/tcc/diffDePalavras";

export function OQueMuda({ antes, depois }: { antes: string; depois: string }) {
  const d = useMemo(() => diffDePalavras(antes, depois), [antes, depois]);
  if (!d || (!d.entram && !d.saem)) return null;
  const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
  return (
    <details data-o-que-muda className="mt-2 text-[13px]">
      <summary className="w-fit cursor-pointer select-none rounded text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 dark:text-white/60">
        Ver o que muda, palavra a palavra ({n(d.entram, "palavra entra", "palavras entram")}, {n(d.saem, "sai", "saem")})
      </summary>
      <p data-o-que-muda-texto className="mt-2 whitespace-pre-wrap break-words leading-relaxed text-slate-700 dark:text-white/75">
        {comContextoCurto(d.pedacos).map((p, i) =>
          p.tipo === "igual" ? <span key={i}>{p.texto}</span>
          : p.tipo === "sai" ? <span key={i}><del data-sai className="rounded bg-rose-500/15 text-rose-800 decoration-rose-500/70 dark:text-rose-200">{p.texto}</del>{/\s$/.test(p.texto) ? null : " "}</span>
          : <ins key={i} data-entra className="rounded bg-emerald-500/20 text-emerald-900 no-underline dark:text-emerald-100">{p.texto}</ins>)}
      </p>
    </details>
  );
}
