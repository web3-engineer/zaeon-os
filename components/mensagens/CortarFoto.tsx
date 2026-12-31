"use client";
/**
 * CortarFoto — #1026 (item 16): a moldura para tirar o que sobra em volta da página. Puxa pelos cantos, pelos lados ou
 * pela moldura inteira; no teclado, as setas movem a alça que está com o foco. Só vale depois de "Pronto".
 */
import { useEffect, useRef, useState, type KeyboardEvent as Tecla, type PointerEvent as Toque } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";
import { INTEIRA, puxar, type Alca, type Corte } from "@/lib/mensagens/editarFoto";
import { useJanela } from "./useJanela";

const ALCAS: { id: Alca; nome: string; lugar: string; cursor: string; canto: boolean }[] = [
  { id: "no", nome: "Canto de cima, à esquerda", lugar: "left-0 top-0", cursor: "cursor-nwse-resize", canto: true },
  { id: "n", nome: "Lado de cima", lugar: "left-1/2 top-0", cursor: "cursor-ns-resize", canto: false },
  { id: "ne", nome: "Canto de cima, à direita", lugar: "left-full top-0", cursor: "cursor-nesw-resize", canto: true },
  { id: "l", nome: "Lado direito", lugar: "left-full top-1/2", cursor: "cursor-ew-resize", canto: false },
  { id: "se", nome: "Canto de baixo, à direita", lugar: "left-full top-full", cursor: "cursor-nwse-resize", canto: true },
  { id: "s", nome: "Lado de baixo", lugar: "left-1/2 top-full", cursor: "cursor-ns-resize", canto: false },
  { id: "so", nome: "Canto de baixo, à esquerda", lugar: "left-0 top-full", cursor: "cursor-nesw-resize", canto: true },
  { id: "o", nome: "Lado esquerdo", lugar: "left-0 top-1/2", cursor: "cursor-ew-resize", canto: false },
];
const FOCO = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300";
const PASSO = 0.02;
const SETAS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const pct = (v: number) => `${v * 100}%`;

export default function CortarFoto({ abrir, inicial, onPronto, onFechar }: {
  /** a foto inteira, já girada (endereço) */
  abrir: () => Promise<string>;
  inicial?: Corte;
  onPronto: (c: Corte) => void;
  onFechar: () => void;
}) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, onFechar);
  const [src, setSrc] = useState<string | null>(null);
  const [erro, setErro] = useState(false);
  const [corte, setCorte] = useState<Corte>(inicial ?? INTEIRA);
  const quadro = useRef<HTMLDivElement>(null);
  const abrirRef = useRef(abrir);
  useEffect(() => {
    let parou = false, url: string | null = null;
    abrirRef.current().then((u) => { url = u; if (parou) URL.revokeObjectURL(u); else setSrc(u); }).catch(() => { if (!parou) setErro(true); });
    return () => { parou = true; if (url) URL.revokeObjectURL(url); };
  }, []);

  const gesto = useRef<{ id: number; alca: Alca; x: number; y: number; de: Corte } | null>(null);
  const aoTocar = (alca: Alca) => (e: Toque<HTMLElement>) => {
    if (gesto.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.stopPropagation();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* o dedo já saiu */ }
    gesto.current = { id: e.pointerId, alca, x: e.clientX, y: e.clientY, de: corte };
  };
  const aoMover = (e: Toque) => {
    const g = gesto.current, r = quadro.current?.getBoundingClientRect();
    if (!g || g.id !== e.pointerId || !r?.width || !r.height) return;
    setCorte(puxar(g.de, g.alca, (e.clientX - g.x) / r.width, (e.clientY - g.y) / r.height));
  };
  const aoSoltar = (e: Toque) => { if (gesto.current?.id === e.pointerId) gesto.current = null; };
  const gestos = (alca: Alca) => ({
    onPointerDown: aoTocar(alca), onPointerMove: aoMover, onPointerUp: aoSoltar, onPointerCancel: aoSoltar,
    onKeyDown: (e: Tecla) => {
      const s = SETAS[e.key];
      if (!s) return;
      e.preventDefault(); e.stopPropagation();
      setCorte((c) => puxar(c, alca, s[0] * PASSO, s[1] * PASSO));
    },
  });
  const inteira = corte.l > 0.996 && corte.a > 0.996;

  return createPortal(
    <div ref={janela} role="dialog" aria-modal="true" aria-label="Cortar a foto" tabIndex={-1} data-cortar-foto=""
      className="fixed inset-0 z-[700] flex select-none flex-col bg-[#0b1020] text-white outline-none">
      <div className="flex shrink-0 items-center gap-1 border-b border-white/10 px-2 py-1.5"
        style={{ paddingTop: "max(0.375rem, env(safe-area-inset-top))", paddingLeft: "max(0.5rem, env(safe-area-inset-left))", paddingRight: "max(0.5rem, env(safe-area-inset-right))" }}>
        <button type="button" onClick={onFechar} aria-label="Cancelar o corte" title="Cancelar (Esc)" className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-white/15 ${FOCO}`}><X className="h-5 w-5" aria-hidden /></button>
        <h2 className="min-w-0 flex-1 truncate px-1 text-[15px] font-semibold">Cortar</h2>
        <button type="button" onClick={() => setCorte(INTEIRA)} disabled={inteira} className={`min-h-[44px] rounded-full px-4 text-[14px] font-semibold transition-colors hover:bg-white/15 disabled:opacity-40 ${FOCO}`}>Foto inteira</button>
        <button type="button" onClick={() => onPronto(corte)} disabled={!src} className={`min-h-[44px] rounded-full bg-cyan-600 px-5 text-[14px] font-semibold transition-colors hover:bg-cyan-500 disabled:opacity-50 ${FOCO}`}>Pronto</button>
      </div>
      <div className="flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden p-7" style={{ paddingBottom: "max(1.75rem, env(safe-area-inset-bottom))" }}>
        {erro ? <p role="alert" className="text-[15px] font-semibold">Não deu para abrir a foto. Tente de novo.</p>
          : !src ? <Loader2 role="status" aria-label="Abrindo a foto" className="h-7 w-7 animate-spin text-cyan-300" /> : (
            <div ref={quadro} className="relative flex max-h-full max-w-full" data-corte={[corte.x, corte.y, corte.l, corte.a].map((v) => v.toFixed(3)).join(" ")}>
              {/* a altura é da janela (e não 100%) porque a caixa toma o tamanho da própria foto */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="A foto inteira" draggable={false} className="block min-h-0 min-w-0 max-w-full object-contain" style={{ maxHeight: "calc(100dvh - 7.5rem - env(safe-area-inset-top) - env(safe-area-inset-bottom))" }} />
              <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
                <div className="absolute shadow-[0_0_0_9999px_rgba(3,7,18,0.66)]" style={{ left: pct(corte.x), top: pct(corte.y), width: pct(corte.l), height: pct(corte.a) }} />
              </div>
              <div role="group" aria-label="Moldura do corte" className="absolute" style={{ left: pct(corte.x), top: pct(corte.y), width: pct(corte.l), height: pct(corte.a) }}>
                <button type="button" aria-label="Mover a moldura" {...gestos("meio")} className={`absolute inset-0 touch-none cursor-move border-2 border-white ${FOCO}`}>
                  {[1, 2].map((n) => <span key={`v${n}`} aria-hidden className="absolute inset-y-0 w-px bg-white/35" style={{ left: `${(n * 100) / 3}%` }} />)}
                  {[1, 2].map((n) => <span key={`h${n}`} aria-hidden className="absolute inset-x-0 h-px bg-white/35" style={{ top: `${(n * 100) / 3}%` }} />)}
                </button>
                {ALCAS.map((a) => (
                  <button key={a.id} type="button" aria-label={a.nome} data-alca={a.id} {...gestos(a.id)}
                    className={`absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-none place-items-center rounded-full ${a.lugar} ${a.cursor} ${a.canto ? "z-10" : ""} ${FOCO}`}>
                    <span aria-hidden className={`bg-white shadow-[0_1px_6px_rgba(0,0,0,0.6)] ${a.canto ? "h-5 w-5 rounded-full" : a.id === "n" || a.id === "s" ? "h-1.5 w-7 rounded-full" : "h-7 w-1.5 rounded-full"}`} />
                  </button>
                ))}
              </div>
            </div>
          )}
      </div>
    </div>,
    document.body,
  );
}
