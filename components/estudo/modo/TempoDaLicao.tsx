"use client";
/**
 * TempoDaLicao — o relógio da lição, no card do título: quanto falta do tempo previsto (lib/estudo/resultado,
 * minutosDaLicao). Só conta com a aba à vista. Acabou = passa a mostrar quanto passou e avisa uma vez, sem travar nada:
 * é para a pessoa não ficar presa na mesma lição. Guarda o tempo de 15 em 15 segundos e ao sair.
 */
import { useEffect, useRef, useState } from "react";
import { relogio } from "@/lib/estudo/resultado";
import { C } from "../estilo";

const GUARDA = 15, AVISO_MS = 9000;

export default function TempoDaLicao({ minutos, inicio, cor, onSegundos, onAcabou }: {
  minutos: number; /** segundos que a pessoa já tinha passado nesta lição */ inicio: number; cor: string;
  onSegundos: (seg: number) => void; onAcabou?: () => void;
}) {
  const total = minutos * 60, [seg, setSeg] = useState(inicio), ref = useRef(inicio), guardado = useRef(inicio);
  const cb = useRef({ onSegundos, onAcabou }); cb.current = { onSegundos, onAcabou };
  const totalRef = useRef(total); totalRef.current = total;
  useEffect(() => {
    const guardar = () => { if (ref.current > guardado.current) { guardado.current = ref.current; cb.current.onSegundos(ref.current); } };
    const t = setInterval(() => {
      // esqueceu a tela aberta: para de contar no triplo do previsto
      if (document.visibilityState === "hidden" || ref.current >= totalRef.current * 3) return;
      ref.current++; setSeg(ref.current);
      if (ref.current === totalRef.current) cb.current.onAcabou?.();
      if (ref.current - guardado.current >= GUARDA) guardar();
    }, 1000);
    return () => { clearInterval(t); guardar(); };
  }, []);
  const falta = total - seg, passou = falta < 0, r = 8, volta = 2 * Math.PI * r;
  return (
    <span role="timer" data-tempo={passou ? "passou" : "dentro"} aria-label={passou ? `Passou ${relogio(-falta)} do tempo previsto` : `Faltam ${relogio(falta)} do tempo previsto`} title={`Tempo previsto: ${minutos} min`}
      className="flex shrink-0 items-center gap-1.5 text-[13.5px] font-semibold tabular-nums" style={{ color: passou ? C.tinta : C.suave }}>
      <svg aria-hidden viewBox="0 0 20 20" className="hidden h-[18px] w-[18px] -rotate-90 sm:block">
        <circle cx="10" cy="10" r={r} fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="2.4" />
        <circle cx="10" cy="10" r={r} fill="none" stroke={cor} strokeWidth="2.4" strokeLinecap="round" strokeDasharray={volta} strokeDashoffset={volta * Math.min(1, seg / total)} />
      </svg>
      {passou ? `+${relogio(-falta)}` : relogio(falta)}
    </span>
  );
}

/** o aviso de que o tempo acabou: aparece embaixo do título e some sozinho */
export function useAvisoDoTempo(): { aviso: boolean; avisar: () => void } {
  const [aviso, setAviso] = useState(false);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(false), AVISO_MS); return () => clearTimeout(t); }, [aviso]);
  return { aviso, avisar: () => setAviso(true) };
}
