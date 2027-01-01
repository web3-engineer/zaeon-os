"use client";
/**
 * PalcoDoSlide — o slide do vídeo do documento: título, tópicos que aparecem frase a frase, o destaque no tópico da vez
 * e a legenda. Com o ponteiro ligado, um ponto de luz viaja até o que está sendo falado e o que já foi dito recua um
 * pouco (lib/videodoc/ponteiro). Clicar num tópico que é falado leva a narração até ele.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { opacidadeDoTopico, pontoDoPonteiro } from "@/lib/videodoc/ponteiro";
import type { Slide } from "@/lib/videodoc/roteiro";

const CIANO = "#7fe0ff", AMARELO = "#ffd36b";
const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

export default function PalcoDoSlide({ slide, numero, total, alvo, revelados, legenda, ponteiro, falados, aoIr }: {
  slide: Slide; numero: number; total: number; alvo: string; revelados: ReadonlySet<string>;
  /** texto da legenda; null = legenda desligada */ legenda: string | null;
  ponteiro: boolean;
  /** os alvos que têm fala neste slide (só esses são clicáveis) */ falados: ReadonlySet<string>;
  aoIr: (alvo: string) => void;
}) {
  const palco = useRef<HTMLDivElement>(null);
  const [ponto, setPonto] = useState<{ x: number; y: number } | null>(null);
  const medir = useCallback(() => {
    const p = palco.current, el = p ? [...p.querySelectorAll<HTMLElement>("[data-alvo]")].find((e) => e.dataset.alvo === alvo) : undefined;
    if (!p || !el) { setPonto(null); return; }
    setPonto(pontoDoPonteiro(el.getBoundingClientRect(), p.getBoundingClientRect()));
  }, [alvo]);
  useLayout(() => { if (ponteiro) medir(); else setPonto(null); }, [ponteiro, medir, numero]);
  useEffect(() => {
    if (!ponteiro) return;
    window.addEventListener("resize", medir); return () => window.removeEventListener("resize", medir);
  }, [ponteiro, medir]);
  const noTitulo = alvo === "titulo";
  // pl-5 = a calha onde o ponto de luz anda, fora do texto
  return (
    <div ref={palco} data-palco-do-slide className="relative flex h-full flex-col pl-5">
      <div className="font-mono text-[10px] tracking-[0.2em]" style={{ color: AMARELO }}>SLIDE {String(numero).padStart(2, "0")} / {String(total).padStart(2, "0")}</div>
      <h2 data-alvo="titulo" className="mt-2 font-mono text-[22px] font-semibold leading-tight transition-opacity duration-500 motion-reduce:transition-none md:text-[28px]"
        style={{ color: noTitulo ? "#fff" : "#e8f6ff", textShadow: noTitulo ? `0 0 18px ${CIANO}88` : undefined, opacity: opacidadeDoTopico({ aceso: noTitulo, visto: true, holofote: ponteiro }) }}>{slide.titulo}</h2>
      <ul className="mt-6 space-y-3">
        {slide.topicos.map((tp) => {
          const aceso = alvo === tp.id, visto = revelados.has(tp.id), clica = falados.has(tp.id);
          const estilo = { opacity: opacidadeDoTopico({ aceso, visto, holofote: ponteiro }), borderColor: aceso ? CIANO : "transparent", background: aceso ? "rgba(127,224,255,.09)" : "transparent", boxShadow: aceso ? `0 0 16px ${CIANO}33` : undefined, color: "#e8f6ff" };
          const dentro = <><span className="mt-1 font-mono text-[11px]" style={{ color: aceso ? CIANO : "rgba(186,230,253,.5)" }}>{aceso ? "▶" : "•"}</span><span>{tp.texto}</span></>;
          const classe = "flex w-full items-start gap-3 rounded-[3px] border px-3 py-2 text-left text-[15px] leading-snug transition-all duration-500 motion-reduce:transition-none md:text-[17px]";
          return (
            <li key={tp.id}>
              {clica
                ? <button type="button" data-alvo={tp.id} aria-current={aceso ? "true" : undefined} onClick={() => aoIr(tp.id)} title="Ir para este ponto do vídeo" className={`${classe} hover:!opacity-100 focus-visible:!opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300`} style={estilo}>{dentro}</button>
                : <div data-alvo={tp.id} className={classe} style={estilo}>{dentro}</div>}
            </li>
          );
        })}
      </ul>
      {legenda !== null && <div className="mt-auto rounded-[3px] bg-black/35 px-3 py-2 text-center text-[14px] text-sky-50/95">{legenda}</div>}
      {ponteiro && ponto && (
        <span data-ponteiro aria-hidden className="pointer-events-none absolute left-0 top-0 h-3 w-3 rounded-full transition-transform duration-500 ease-out motion-reduce:transition-none"
          style={{ transform: `translate(${ponto.x - 6}px, ${ponto.y - 6}px)`, background: "#fff", boxShadow: `0 0 0 3px ${AMARELO}55, 0 0 14px 4px ${AMARELO}` }} />
      )}
    </div>
  );
}
