"use client";
/**
 * lib/mensagens/useMarcarLidaNoEscritorio.ts — ler um canal no ESCRITÓRIO anda o cursor das Mensagens (POST /lida),
 * senão o que já foi lido lá aparece como não lido aqui. Espera 1,5 s depois da última mensagem (como a conversa das
 * Mensagens). Flag MENSAGENS desligada → a rota dá 404 e o hook para de tentar nesta aba.
 */
import { useEffect } from "react";
import { avisarQueLeu } from "./useMensagensResumo";

export const ESPERA_LIDA_MS = 1_500;
let desligada = false;
/** Só pra teste. */
export const _reiniciarParaTeste = () => { desligada = false; };

export function useMarcarLidaNoEscritorio(canalId: string | null, visivel: boolean, quantasMensagens: number): void {
  useEffect(() => {
    if (!canalId || !visivel || desligada) return;
    const t = setTimeout(() => {
      void fetch(`/api/canal/${canalId}/lida`, { method: "POST" })
        .then((r) => { if (r.status === 404) desligada = true; else if (r.ok) avisarQueLeu(); })
        .catch(() => undefined);
    }, ESPERA_LIDA_MS);
    return () => clearTimeout(t);
  }, [canalId, visivel, quantasMensagens]);
}
