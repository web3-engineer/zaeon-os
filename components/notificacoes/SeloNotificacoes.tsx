"use client";
/**
 * SeloNotificacoes — o número azul no botão Perfil da barra do Laboratório (#914), igual ao do Mensagens.
 * Clicar no NÚMERO abre a lista pequena ao lado do botão (responde sem sair da tela); clicar no botão continua
 * abrindo o Perfil, onde fica a lista completa. O botão se registra como âncora do pop-up.
 * A lista pequena vai para o <body> (portal): a barra tem vidro (backdrop-filter), que prenderia o `fixed`.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { textoDoSelo } from "@/lib/notificacoes/central";
import { useNotificacoes } from "./NotificacoesProvider";
import ListaNotificacoes from "./ListaNotificacoes";
import { posicaoAoLado } from "./PopupNotificacoes";
import { useSeguirAncora } from "./seguirAncora";

/**
 * `barraAberta`: com a barra lateral fechada, a caixa tem a largura do ícone (38 px, a mesma do `pill` da página).
 * Sem isso a caixa fica com a largura da barra aberta (~256 px, escondida): o número ia para baixo do board e o
 * pop-up abria longe do ícone (achado no teste do #914).
 */
export default function SeloNotificacoes({ children, onVerTodas, barraAberta = true }: { children: ReactNode; onVerTodas: () => void; barraAberta?: boolean }) {
  const { contador, registrarAncora, marcarVisto } = useNotificacoes();
  const [aberta, setAberta] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const painel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    registrarAncora(caixa.current);
    return () => registrarAncora(null);
  }, [registrarAncora]);

  // #917: segue o ícone quando a barra abre ou fecha (antes só no resize da janela)
  const medir = useCallback(() => setPos(posicaoAoLado(caixa.current?.getBoundingClientRect() ?? null, window.innerHeight, window.innerWidth)), []);
  useSeguirAncora(caixa.current, aberta, medir);

  useEffect(() => {
    if (!aberta) return;
    const fora = (e: MouseEvent) => {
      const alvo = e.target as Node;
      if (!painel.current?.contains(alvo) && !caixa.current?.contains(alvo)) setAberta(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAberta(false); };
    document.addEventListener("mousedown", fora);
    window.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); window.removeEventListener("keydown", esc); };
  }, [aberta]);

  const alternar = () => {
    setAberta((v) => {
      if (!v) marcarVisto();
      return !v;
    });
  };

  return (
    <div ref={caixa} data-testid="caixa-selo" className={barraAberta ? "relative" : "relative w-[38px]"}>
      {children}
      {contador > 0 && (
        <button type="button" onClick={(e) => { e.stopPropagation(); alternar(); }} aria-expanded={aberta} aria-haspopup="dialog"
          aria-label={`${contador} notificações novas`} title="Ver notificações" data-testid="selo-perfil"
          className="absolute -right-1 -top-1 z-10 min-w-[20px] h-[20px] px-1.5 grid place-items-center rounded-full bg-blue-600 text-[10px] font-bold text-white ring-2 ring-white dark:ring-[#0b1020]">
          {textoDoSelo(contador)}
        </button>
      )}
      {aberta && typeof document !== "undefined" && createPortal(
        <div ref={painel} role="dialog" aria-label="Notificações" data-testid="lista-pequena"
          style={pos ? { top: pos.top, left: pos.left } : undefined}
          className={`fixed z-[70] transition-[top,left] duration-200 ease-out motion-reduce:transition-none w-[340px] max-w-[calc(100vw-24px)] p-2 rounded-2xl border border-white/60 dark:border-white/[0.12] bg-white dark:bg-[#0b1020] shadow-[0_18px_50px_-20px_rgba(37,99,235,0.45)] dark:shadow-[0_18px_50px_-20px_rgba(0,0,0,0.8)] ${pos ? "" : "top-[76px] right-3"}`}>
          <ListaNotificacoes compacta rodape={
            <button type="button" onClick={() => { setAberta(false); onVerTodas(); }}
              className="mt-1 min-h-[36px] rounded-lg text-[12px] font-bold text-cyan-600 dark:text-cyan-300 hover:bg-slate-500/10 dark:hover:bg-white/10">
              Ver todas no Perfil
            </button>
          } />
        </div>,
        document.body,
      )}
    </div>
  );
}
