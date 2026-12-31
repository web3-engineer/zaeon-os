"use client";
/**
 * PrepararFotos — #1026 (itens 14 a 17): as fotos escolhidas, grandes, antes de enviar. Cobre a conversa e deixa o campo
 * embaixo: a legenda e o enviar são os de sempre. Girar, cortar, tirar, juntar mais uma e mudar a ordem (arrastando a
 * miniatura ou com Ctrl + setas). O ✕ volta para a conversa sem perder as fotos: elas ficam na bandeja.
 */
import { useCallback, useRef, useState, type KeyboardEvent as Tecla, type PointerEvent as Toque } from "react";
import { Crop, Loader2, Plus, RotateCw, Trash2, X } from "lucide-react";
import { TXT, TXT_2 } from "@/lib/canal/vidro";
import type { Corte, Edicao } from "@/lib/mensagens/editarFoto";
import { useFecharNoVoltar } from "@/lib/ui/useFecharNoVoltar";
import type { AnexoNaBandeja } from "./BandejaAnexos";
import CortarFoto from "./CortarFoto";

export type FotoParaEnviar = AnexoNaBandeja & { edicao?: Edicao; /** o GIF perderia o movimento: vai como está */ semEdicao?: boolean };

const LADO_PX = 52;
const VAO_PX = 8;
const ARRASTA_PX = 6;
/** celular deitado: as miniaturas sobem para a barra de cima, e a foto fica com a altura toda */
const FILA_DEITADO = "[@media(max-height:480px)_and_(min-width:640px)_and_(pointer:coarse)]:absolute [@media(max-height:480px)_and_(min-width:640px)_and_(pointer:coarse)]:left-[184px] [@media(max-height:480px)_and_(min-width:640px)_and_(pointer:coarse)]:top-0 [@media(max-height:480px)_and_(min-width:640px)_and_(pointer:coarse)]:h-14 [@media(max-height:480px)_and_(min-width:640px)_and_(pointer:coarse)]:p-0 [@media(max-height:480px)_and_(min-width:640px)_and_(pointer:coarse)]:[&>p]:hidden";
const FOCO = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300";
const BOTAO = `grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-black/5 disabled:opacity-40 dark:hover:bg-white/10 ${FOCO} ${TXT}`;

export default function PrepararFotos({ fotos, atual, cabeMais, altura, onAtual, onFechar, onGirar, onCortar, inteira, onTirar, onMover, onMais, onTentarDeNovo }: {
  fotos: readonly FotoParaEnviar[];
  /** a chave da que está grande */
  atual: string | null;
  cabeMais: boolean;
  /** até onde vai: o topo do campo (px) */
  altura: number;
  onAtual: (chave: string) => void;
  onFechar: () => void;
  onGirar: (chave: string) => void;
  onCortar: (chave: string, c: Corte) => void;
  /** a foto inteira, já girada, para a tela do corte */
  inteira: (chave: string) => Promise<string>;
  onTirar: (chave: string) => void;
  onMover: (chave: string, alvo: string) => void;
  onMais: () => void;
  onTentarDeNovo: (chave: string) => void;
}) {
  const f = fotos.find((x) => x.chave === atual) ?? fotos[0];
  const [cortando, setCortando] = useState<string | null>(null);
  // o ◀ do Android fecha só o corte
  const fecharCorte = useCallback(() => setCortando(null), []);
  useFecharNoVoltar(!!cortando, fecharCorte);
  const [aviso, setAviso] = useState("");
  const lista = useRef<HTMLUListElement>(null);
  // a miniatura sendo arrastada: o quanto andou e o lugar em que cairia
  const [arrasto, setArrasto] = useState<{ de: number; para: number; dx: number } | null>(null);
  const gesto = useRef<{ id: number; x: number; de: number; andou: boolean } | null>(null);
  const arrastou = useRef(false);
  if (!f) return null;
  const n = fotos.indexOf(f) + 1;
  const passo = LADO_PX + VAO_PX;

  const focar = (chave: string) => requestAnimationFrame(() => lista.current?.querySelector<HTMLElement>(`[data-miniatura-foto="${chave}"]`)?.focus());
  const mover = (de: number, para: number) => {
    const quem = fotos[de], alvo = fotos[para];
    if (!quem || !alvo || de === para) return;
    onMover(quem.chave, alvo.chave);
    setAviso(`Foto ${de + 1} foi para o lugar ${para + 1} de ${fotos.length}`);
  };
  const aoTocar = (i: number) => (e: Toque<HTMLElement>) => {
    arrastou.current = false;
    if (gesto.current || fotos.length < 2 || (e.pointerType === "mouse" && e.button !== 0)) return;
    gesto.current = { id: e.pointerId, x: e.clientX, de: i, andou: false };
  };
  const aoMover = (e: Toque<HTMLElement>) => {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    if (!g.andou) {
      if (Math.abs(dx) < ARRASTA_PX) return;
      g.andou = true; arrastou.current = true;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* o dedo já saiu */ }
    }
    const preso = Math.min((fotos.length - 1 - g.de) * passo, Math.max(-g.de * passo, dx));
    setArrasto({ de: g.de, para: g.de + Math.round(preso / passo), dx: preso });
  };
  const aoSoltar = (e: Toque) => {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    gesto.current = null;
    if (g.andou && arrasto && e.type === "pointerup") mover(arrasto.de, arrasto.para);
    setArrasto(null);
  };
  const aoTeclar = (i: number) => (e: Tecla) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const j = i + (e.key === "ArrowRight" ? 1 : -1);
    if (!fotos[j]) return;
    if (e.ctrlKey || e.metaKey) { mover(i, j); focar(fotos[i]!.chave); }
    else { onAtual(fotos[j]!.chave); focar(fotos[j]!.chave); }
  };
  /** enquanto uma é arrastada, as outras abrem espaço */
  const desvio = (i: number) => {
    if (!arrasto) return 0;
    if (i === arrasto.de) return arrasto.dx;
    if (i > arrasto.de && i <= arrasto.para) return -passo;
    if (i < arrasto.de && i >= arrasto.para) return passo;
    return 0;
  };
  const semEdicao = f.semEdicao ? "O GIF vai como está" : undefined;

  return (
    <section aria-label="Fotos para enviar" data-preparar-fotos="" style={{ height: altura || "100%" }}
      className="absolute inset-x-0 top-0 z-30 flex select-none flex-col overflow-hidden rounded-t-[inherit] bg-white dark:bg-[#0b1020]">
      <div className="flex min-h-[56px] shrink-0 items-center gap-0.5 border-b border-slate-900/[0.08] px-2 dark:border-white/10">
        <button type="button" onClick={onFechar} aria-label="Voltar para a conversa" title="Voltar para a conversa (Esc)" className={BOTAO}><X className="h-5 w-5" aria-hidden /></button>
        <h2 className={`min-w-0 flex-1 truncate px-1 text-[16px] font-bold ${TXT}`}>{fotos.length === 1 ? "Enviar foto" : `Enviar ${fotos.length} fotos`}</h2>
        <button type="button" onClick={() => onTirar(f.chave)} aria-label="Tirar esta foto" title="Tirar esta foto" className={BOTAO}><Trash2 className="h-[19px] w-[19px]" aria-hidden /></button>
        <button type="button" onClick={() => onGirar(f.chave)} disabled={f.semEdicao} aria-label="Girar" title={semEdicao ?? "Girar"} className={BOTAO}><RotateCw className="h-5 w-5" aria-hidden /></button>
        <button type="button" onClick={() => setCortando(f.chave)} disabled={f.semEdicao} aria-label="Cortar" title={semEdicao ?? "Cortar"} className={BOTAO}><Crop className="h-5 w-5" aria-hidden /></button>
      </div>
      <div className="relative min-h-0 flex-1 p-3">
        {f.previa
          // eslint-disable-next-line @next/next/no-img-element
          ? <img key={f.chave} src={f.previa} alt={fotos.length === 1 ? "A foto que vai ser enviada" : `Foto ${n} de ${fotos.length}`} data-foto-previa="" draggable={false} className="h-full w-full object-contain" />
          : <Loader2 role="status" aria-label="Preparando a foto" className="absolute left-1/2 top-1/2 -ml-3.5 -mt-3.5 h-7 w-7 animate-spin text-cyan-600 dark:text-cyan-300" />}
        {f.estado !== "guardado" && (
          <div role="status" className="absolute inset-x-0 bottom-3 flex justify-center px-3">
            <span className="flex max-w-full items-center gap-2 rounded-full bg-slate-900/85 py-1 pl-3.5 pr-3.5 text-[13px] font-semibold text-white">
              <span className="min-w-0 truncate py-1">{f.estado === "erro" ? f.erro || "Não subiu" : f.estado === "enviando" ? `Subindo… ${f.porcento ?? 0}%` : "Preparando…"}</span>
              {f.estado === "erro" && <button type="button" onClick={() => onTentarDeNovo(f.chave)} className="-mr-2 min-h-[36px] shrink-0 rounded-full px-3 text-cyan-300 hover:bg-white/10">Tentar de novo</button>}
            </span>
          </div>
        )}
      </div>
      <div className={`flex shrink-0 items-center gap-3 px-3 pb-1 ${FILA_DEITADO}`}>
        <ul ref={lista} aria-label="Fotos, na ordem em que vão" className="flex" style={{ gap: VAO_PX }}>
          {fotos.map((x, i) => (
            <li key={x.chave} style={{ transform: `translateX(${desvio(i)}px)` }} className={`relative ${arrasto ? i === arrasto.de ? "z-10" : "transition-transform duration-150 motion-reduce:transition-none" : ""}`}>
              <button type="button" data-miniatura-foto={x.chave} aria-current={x === f ? "true" : undefined} aria-label={`Foto ${i + 1} de ${fotos.length}${x.estado === "erro" ? ", não subiu" : ""}`}
                aria-keyshortcuts={fotos.length > 1 ? "Control+ArrowLeft Control+ArrowRight" : undefined}
                onPointerDown={aoTocar(i)} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={aoSoltar} onKeyDown={aoTeclar(i)}
                onClick={() => { if (!arrastou.current) onAtual(x.chave); arrastou.current = false; }}
                style={{ width: LADO_PX, height: LADO_PX }}
                className={`relative block touch-none overflow-hidden rounded-xl border-2 bg-slate-200 dark:bg-white/10 ${fotos.length > 1 ? "cursor-grab active:cursor-grabbing" : ""} ${x === f ? "border-cyan-600 dark:border-cyan-300" : x.estado === "erro" ? "border-rose-500" : "border-transparent"} ${FOCO}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {x.previa && <img src={x.previa} alt="" draggable={false} className="h-full w-full object-cover" />}
                {(x.estado === "na_fila" || x.estado === "enviando") && <span aria-hidden className="absolute inset-0 grid place-items-center bg-slate-900/40"><Loader2 className="h-4 w-4 animate-spin text-white" /></span>}
              </button>
            </li>
          ))}
        </ul>
        {cabeMais && (
          <button type="button" onClick={onMais} aria-label="Juntar mais uma foto" title="Juntar mais uma foto" style={{ width: LADO_PX, height: LADO_PX }}
            className={`grid shrink-0 place-items-center rounded-xl border-2 border-dashed border-slate-400 transition-colors hover:bg-black/5 dark:border-white/35 dark:hover:bg-white/10 ${TXT_2} ${FOCO}`}><Plus className="h-5 w-5" aria-hidden /></button>
        )}
        {fotos.length > 1 && <p className={`hidden min-w-0 truncate text-[13px] md:block ${TXT_2}`}>Arraste para mudar a ordem</p>}
      </div>
      <p aria-live="polite" className="sr-only">{aviso}</p>
      {cortando && (
        <CortarFoto abrir={() => inteira(cortando)} inicial={fotos.find((x) => x.chave === cortando)?.edicao?.corte}
          onFechar={fecharCorte} onPronto={(c) => { onCortar(cortando, c); setCortando(null); }} />
      )}
    </section>
  );
}
