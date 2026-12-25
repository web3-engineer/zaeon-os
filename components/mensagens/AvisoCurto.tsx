"use client";
/**
 * AvisoCurto (#991 PR 2, achado 19) — a pílula escura que confirma o que aconteceu ("Encaminhada para 3 conversas").
 * Antes sumia em 2,5 s: não dava tempo de ler. Agora fica AVISO_CURTO_MS e não some enquanto o mouse ou o dedo estiver
 * em cima dela (como o snackbar do Material e o toast do Slack); saiu de cima, conta de novo.
 */
import { useEffect, useRef, useState } from "react";

export const AVISO_CURTO_MS = 4_500;

export default function AvisoCurto({ texto, onSumir, ms = AVISO_CURTO_MS, className = "", ...dados }: {
  texto: string;
  onSumir: () => void;
  ms?: number;
  className?: string;
} & { [k: `data-${string}`]: string }) {
  const [parado, setParado] = useState(false);
  const sumir = useRef(onSumir);
  sumir.current = onSumir;
  useEffect(() => {
    if (parado) return;
    const t = setTimeout(() => sumir.current(), ms);
    return () => clearTimeout(t);
  }, [texto, parado, ms]);
  return (
    <div role="status" {...dados}
      onPointerEnter={() => setParado(true)} onPointerLeave={() => setParado(false)} onPointerCancel={() => setParado(false)}
      onTouchStart={() => setParado(true)} onTouchEnd={() => setParado(false)}
      className={`max-w-[90%] truncate rounded-full bg-slate-900/90 px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(15,23,42,0.45)] dark:bg-white/95 dark:text-slate-900 ${className}`}>
      {texto}
    </div>
  );
}
