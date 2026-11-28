"use client";
/**
 * lib/mensagens/useMensagensResumo.ts — o selo de não lidas da aba Mensagens na sidebar do lab. A mesma resposta diz se
 * a flag MENSAGENS está ligada (404 = desligada → a aba nem aparece, e o hook para de perguntar). Atualiza a cada
 * minuto e quando a janela volta ao foco.
 */
import { useEffect, useRef, useState } from "react";

export const INTERVALO_RESUMO_MS = 60_000;

export function useMensagensResumo(): { ligado: boolean; naoLidas: number } {
  const [estado, setEstado] = useState({ ligado: false, naoLidas: 0 });
  const desligada = useRef(false);

  useEffect(() => {
    let vivo = true;
    const perguntar = async () => {
      if (desligada.current) return;
      const r = await fetch("/api/mensagens?resumo=1").catch(() => null);
      if (!vivo || !r) return;
      if (r.status === 404) { desligada.current = true; setEstado({ ligado: false, naoLidas: 0 }); return; }
      if (!r.ok) return;   // 401/500: mantém o que tinha
      const j = await r.json().catch(() => null);
      if (vivo) setEstado({ ligado: true, naoLidas: Number(j?.naoLidas) || 0 });
    };
    void perguntar();
    const t = setInterval(() => { void perguntar(); }, INTERVALO_RESUMO_MS);
    const foco = () => { void perguntar(); };
    window.addEventListener("focus", foco);
    return () => { vivo = false; clearInterval(t); window.removeEventListener("focus", foco); };
  }, []);

  return estado;
}
