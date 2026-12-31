"use client";
/** TelaPorCima — #998 PR 2: a tela que cobre a coluna da conversa ("‹ Arquivos da conversa", "‹ Informações do grupo") */
import { useRef, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { TXT } from "@/lib/canal/vidro";
import { useJanela } from "./useJanela";

export default function TelaPorCima({ titulo, onFechar, children }: { titulo: string; onFechar: () => void; children: ReactNode }) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, onFechar);
  return (
    <div ref={janela} role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} data-tela-por-cima=""
      className="absolute inset-0 z-40 flex flex-col overflow-hidden rounded-[inherit] bg-white outline-none dark:bg-[#0b1020]">
      <div className="flex min-h-[60px] shrink-0 items-center gap-1 border-b border-slate-900/[0.08] px-2 dark:border-white/10">
        <button type="button" onClick={onFechar} aria-label="Voltar para a conversa" className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-black/5 dark:hover:bg-white/10 ${TXT}`}><ChevronLeft className="h-6 w-6" aria-hidden /></button>
        <h2 className={`min-w-0 truncate text-[16px] font-bold ${TXT}`}>{titulo}</h2>
      </div>
      {children}
    </div>
  );
}
