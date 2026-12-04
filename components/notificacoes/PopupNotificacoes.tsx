"use client";
/**
 * PopupNotificacoes — o pop-up de notificação nova (#914), em QUALQUER página do site (montado em app/layout.tsx).
 * No Laboratório aponta para o botão Perfil da barra (ele se registra como âncora); fora dele, ou com a barra
 * escondida (celular), aparece no canto de cima, abaixo do menu.
 * Cada notificação abre o pop-up uma vez: Aceitar e abrir / Recusar / Ver depois (Esc = Ver depois).
 */
import { useEffect, useLayoutEffect, useState } from "react";
import AgentAvatar from "@/components/agents/AgentAvatar";
import { ROTULO_ORIGEM, rotuloAceitar } from "@/lib/notificacoes/central";
import { useNotificacoes } from "./NotificacoesProvider";

type Posicao = { top: number; left: number; seta: boolean } | null;

/** Largura do pop-up e da lista pequena (o maior dos dois) e a folga até a borda da tela. */
const LARGURA = 340;
const FOLGA = 12;

/**
 * Onde o pop-up fica: ao lado da âncora visível, ou null (canto de cima). Exportada para teste.
 * Âncora fora da tela (no celular a barra lateral fica escondida à esquerda) → null: nunca abre cortado.
 * Sem espaço à direita da âncora → null também.
 */
export function posicaoAoLado(
  r: { top: number; left?: number; right: number; width: number; height: number } | null,
  alturaTela: number,
  larguraTela: number = Number.POSITIVE_INFINITY,
): Posicao {
  if (!r || r.width <= 0 || r.height <= 0) return null;
  if (r.right <= 0 || (r.left ?? r.right - r.width) >= larguraTela) return null;
  const left = r.right + 14;
  if (left + LARGURA + FOLGA > larguraTela) return null;
  const top = Math.max(FOLGA, Math.min(r.top + r.height / 2 - 34, alturaTela - 180));
  return { top, left, seta: true };
}

export default function PopupNotificacoes() {
  const { proximaDoPopup: n, ocupado, responder, verDepois, ancora } = useNotificacoes();
  const [pos, setPos] = useState<Posicao>(null);

  useLayoutEffect(() => {
    if (!n) return;
    const medir = () => setPos(posicaoAoLado(ancora?.isConnected ? ancora.getBoundingClientRect() : null, window.innerHeight, window.innerWidth));
    medir();
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => { window.removeEventListener("resize", medir); window.removeEventListener("scroll", medir, true); };
  }, [n, ancora]);

  useEffect(() => {
    if (!n) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") verDepois(n); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [n, verDepois]);

  if (!n) return null;
  const lugar = pos
    ? { style: { top: pos.top, left: pos.left }, className: "fixed z-[70] w-[300px]" }
    : { style: undefined, className: "fixed z-[70] top-[76px] inset-x-3 sm:inset-x-auto sm:right-4 sm:w-[320px]" };

  return (
    <div role="dialog" aria-live="polite" aria-label="Nova notificação" data-testid="popup-notificacao" style={lugar.style}
      className={`${lugar.className} rounded-2xl border border-cyan-400/50 bg-white dark:bg-[#0f1630] p-3 shadow-[0_18px_50px_-20px_rgba(37,99,235,0.55)] dark:shadow-[0_18px_50px_-20px_rgba(0,0,0,0.85)]`}>
      {pos?.seta && <span aria-hidden className="absolute -left-[7px] top-[26px] h-3 w-3 rotate-45 border-b border-l border-cyan-400/50 bg-white dark:bg-[#0f1630]" />}
      <div className="flex items-start gap-2.5">
        <AgentAvatar src={n.pessoa.avatar} nome={n.pessoa.nome} size={32} />
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] font-black uppercase tracking-widest text-cyan-700 dark:text-cyan-300">{ROTULO_ORIGEM[n.origem]}</p>
          <p className="text-[12.5px] leading-snug text-slate-900 dark:text-white">{n.texto}</p>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => void responder(n, true, { abrir: true })} disabled={ocupado === n.chave}
          className="min-h-[34px] px-3 rounded-lg text-[12px] font-bold bg-blue-600 text-white dark:bg-cyan-400 dark:text-slate-900 disabled:opacity-40">{rotuloAceitar(n)}</button>
        <button type="button" onClick={() => void responder(n, false)} disabled={ocupado === n.chave}
          className="min-h-[34px] px-3 rounded-lg text-[12px] font-bold border border-slate-300/70 dark:border-white/10 text-slate-700 dark:text-white/80 hover:bg-slate-500/10 dark:hover:bg-white/10 disabled:opacity-40">Recusar</button>
        <button type="button" onClick={() => verDepois(n)}
          className="min-h-[34px] px-2 rounded-lg text-[12px] font-bold text-slate-500 dark:text-white/55 hover:underline">Ver depois</button>
      </div>
    </div>
  );
}
