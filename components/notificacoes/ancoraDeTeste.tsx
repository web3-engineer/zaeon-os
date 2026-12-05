"use client";
/**
 * Só para testes (#917): o pop-up só abre colado no botão Perfil do Laboratório. Este é um botão Perfil de mentira,
 * "visível" na tela — o jsdom não mede nada, então o tamanho vem na mão.
 */
import React from "react";
import { useNotificacoes } from "./NotificacoesProvider";

export type RetanguloDeTeste = { top: number; left: number; right: number; bottom: number; width: number; height: number };
export const NA_TELA: RetanguloDeTeste = { top: 400, left: 20, right: 58, bottom: 438, width: 38, height: 38 };

export function AncoraDeTeste({ rect = NA_TELA, medida }: { rect?: RetanguloDeTeste; medida?: { atual: RetanguloDeTeste } }) {
  const { registrarAncora } = useNotificacoes();
  const ref = React.useCallback((el: HTMLDivElement | null) => {
    if (el) el.getBoundingClientRect = () => ({ x: 0, y: 0, toJSON: () => ({}), ...(medida ? medida.atual : rect) } as DOMRect);
    registrarAncora(el);
  }, [registrarAncora, rect, medida]);
  return <div ref={ref} data-testid="ancora-perfil" />;
}
