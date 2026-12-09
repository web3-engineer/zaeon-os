"use client";
/**
 * useEstiloMapa — o estilo de desenho do mapa que ESTA pessoa escolheu, guardado no aparelho (localStorage), como os
 * painéis da sala (#943). Lê depois de montar (o servidor não tem localStorage: sem diferença na hidratação).
 */
import { useCallback, useEffect, useState } from "react";
import { ehEstilo, type EstiloMapa } from "./estilos";

/** o padrão de quem ainda não escolheu: a linha do tempo de engrenagens (pedido do dono, 09/12) */
export const ESTILO_PADRAO: EstiloMapa = "engrenagens";

export const chaveEstilo = (userId: string | null): string => (userId ? `zaeon.mapa.estilo:${userId}` : "zaeon.mapa.estilo");

export function useEstiloMapa(userId: string | null): [EstiloMapa, (e: EstiloMapa) => void] {
  const [estilo, setEstilo] = useState<EstiloMapa>(ESTILO_PADRAO);
  useEffect(() => {
    let v: string | null = null;
    try { v = localStorage.getItem(chaveEstilo(userId)); } catch { /* sem armazenamento: fica o padrão */ }
    setEstilo(ehEstilo(v) ? v : ESTILO_PADRAO);
  }, [userId]);
  // outra aba da mesma pessoa trocou o estilo: esta acompanha (senão gravaria por cima um estilo velho)
  useEffect(() => {
    const chave = chaveEstilo(userId);
    const aoMudar = (e: StorageEvent) => { if (e.key === chave && ehEstilo(e.newValue)) setEstilo(e.newValue); };
    window.addEventListener("storage", aoMudar);
    return () => window.removeEventListener("storage", aoMudar);
  }, [userId]);
  const escolher = useCallback((e: EstiloMapa) => {
    setEstilo(e);
    try { localStorage.setItem(chaveEstilo(userId), e); } catch { /* sem armazenamento: vale só agora */ }
  }, [userId]);
  return [estilo, escolher];
}
