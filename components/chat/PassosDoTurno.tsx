"use client";
/**
 * O que a IA já fez neste turno e o que está fazendo agora (lib/agent/tarefas), fechado numa linha até a pessoa abrir.
 * E o recado de quando a conversa está grande demais para a IA reler inteira.
 */
import { recadoDoUso, usoDaConversa, type Passo } from "@/lib/agent/tarefas";

export function PassosDoTurno({ passos }: { passos?: Passo[] }) {
  if (!passos || passos.length < 2) return null;
  const feitos = passos.filter((p) => p.estado === "feito").length;
  return (
    <details className="mt-1.5 text-xs text-slate-500 dark:text-white/50">
      <summary className="cursor-pointer select-none w-fit rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">{feitos} de {passos.length} passos feitos</summary>
      <ol className="mt-1.5 space-y-1" aria-live="polite">
        {passos.map((p, i) => (
          <li key={i} className="flex items-start gap-2">
            <span aria-hidden className={`mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full ${p.estado === "feito" ? "bg-emerald-500" : "bg-cyan-400 motion-safe:animate-pulse"}`} />
            <span className={p.estado === "feito" ? "" : "text-slate-700 dark:text-white/80"}>{p.rotulo}<span className="sr-only">{p.estado === "feito" ? " (feito)" : " (em curso)"}</span></span>
          </li>
        ))}
      </ol>
    </details>
  );
}

export function UsoDaConversa({ textos }: { textos: readonly string[] }) {
  const recado = recadoDoUso(usoDaConversa(textos));
  if (!recado) return null;
  return <p role="status" className="mb-1.5 px-1 text-xs text-slate-500 dark:text-white/50">{recado}</p>;
}
