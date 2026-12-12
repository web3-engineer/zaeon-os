"use client";
/**
 * lib/mensagens/useMensagensResumo.ts — o selo de não lidas da aba Mensagens na sidebar do lab. A mesma resposta diz se
 * a flag MENSAGENS está ligada ({ ligado: false } — ou 404, de um servidor antigo — = desligada → a aba nem aparece, e o
 * hook para de perguntar). Atualiza a cada
 * minuto e quando a janela volta ao foco.
 */
import { useEffect, useRef, useState } from "react";

export const INTERVALO_RESUMO_MS = 60_000;

export type ResumoMensagens = { ligado: boolean; naoLidas: number; /** já sabe se a flag está ligada (200 ou 404) */ pronto: boolean };

/** `?tab=mensagens` (link, aba lembrada) com a flag DESLIGADA → a aba não abre. Antes do resumo responder, não barra. */
export const abaMensagensBarrada = (aba: string, r: Pick<ResumoMensagens, "ligado" | "pronto">): boolean => aba === "mensagens" && r.pronto && !r.ligado;

export function useMensagensResumo(): ResumoMensagens {
  const [estado, setEstado] = useState<ResumoMensagens>({ ligado: false, naoLidas: 0, pronto: false });
  const desligada = useRef(false);

  useEffect(() => {
    let vivo = true;
    const perguntar = async () => {
      if (desligada.current) return;
      // #963 PR 2: aba escondida também pergunta o selo, mas não conta como "online"
      const fundo = typeof document !== "undefined" && document.visibilityState === "hidden" ? "&fundo=1" : "";
      const r = await fetch(`/api/mensagens?resumo=2${fundo}`).catch(() => null);
      if (!vivo || !r) return;
      if (r.status === 404) { desligada.current = true; setEstado({ ligado: false, naoLidas: 0, pronto: true }); return; }
      if (!r.ok) return;   // 401/500: mantém o que tinha
      const j = await r.json().catch(() => null);
      if (!vivo) return;
      if (j?.ligado === false) { desligada.current = true; setEstado({ ligado: false, naoLidas: 0, pronto: true }); return; }
      setEstado({ ligado: true, naoLidas: Number(j?.naoLidas) || 0, pronto: true });
    };
    void perguntar();
    const t = setInterval(() => { void perguntar(); }, INTERVALO_RESUMO_MS);
    const foco = () => { void perguntar(); };
    window.addEventListener("focus", foco);
    return () => { vivo = false; clearInterval(t); window.removeEventListener("focus", foco); };
  }, []);

  return estado;
}
