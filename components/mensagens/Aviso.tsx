"use client";
/**
 * Aviso — #978 (item 5): um só jeito de avisar nas Mensagens. Caixa com fundo e borda (a mesma da Nova conversa), um X
 * para fechar e, se não for `fixo`, some sozinha depois de alguns segundos. Antes o aviso do limite de fixadas era só
 * texto vermelho em cima da caixa de mensagem, e ficava lá até abrir outra conversa.
 */
import { useEffect } from "react";
import { X } from "lucide-react";

export const AVISO_SOME_MS = 6_000;

export const CAIXA_AVISO = "flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-700 shadow-[0_4px_16px_-6px_rgba(15,23,42,0.35)] ring-1 ring-inset ring-rose-600/25 dark:bg-[#2a1620] dark:text-rose-200 dark:ring-rose-300/25";

export default function Aviso({ texto, onFechar, fixo = false, className = "" }: {
  texto: string;
  onFechar: () => void;
  /** não some sozinho nem tem X (ex.: a conversa nem abriu — sem o aviso, a tela ficaria vazia sem explicação) */
  fixo?: boolean;
  className?: string;
}) {
  useEffect(() => {
    if (fixo) return;
    const t = setTimeout(onFechar, AVISO_SOME_MS);
    return () => clearTimeout(t);
  }, [texto, fixo, onFechar]);
  return (
    <div role="alert" data-aviso="" className={`${CAIXA_AVISO} ${className}`}>
      <span className="min-w-0 flex-1 py-0.5">{texto}</span>
      {!fixo && <button type="button" onClick={onFechar} aria-label="Fechar o aviso" className="-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-rose-600/10 dark:hover:bg-rose-300/10">
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>}
    </div>
  );
}
