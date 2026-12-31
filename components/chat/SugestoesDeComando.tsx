"use client";
/** Enquanto a pessoa digita "/res", mostra os comandos de barra que começam assim; escolher um completa o nome. */
import { lerComandos, sugerir } from "@/lib/chat/comandos";
import type { Armazem } from "@/lib/chat/threads";

export function SugestoesDeComando({ texto, armazem, aoEscolher }: { texto: string; armazem: Armazem; aoEscolher: (novo: string) => void }) {
  if (!texto.startsWith("/")) return null;
  const lista = sugerir(texto, lerComandos(armazem)).slice(0, 6);
  if (!lista.length) return null;
  return (
    <ul aria-label="Comandos de barra" className="flex flex-wrap gap-1.5 px-1 pb-2">
      {lista.map((c) => (
        <li key={c.nome}><button type="button" title={c.pedido} onClick={() => aoEscolher(`/${c.nome} `)} className="rounded-full border border-slate-300 px-2.5 py-0.5 text-[12px] text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 dark:border-white/15 dark:text-white/80">/{c.nome}</button></li>
      ))}
    </ul>
  );
}
