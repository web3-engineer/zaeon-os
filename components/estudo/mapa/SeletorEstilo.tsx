"use client";
/**
 * SeletorEstilo — o estilo do mapa num PAINEL DE INTERRUPTORES preso à moldura (pedido do dono: nada de botões
 * soltos). Cada chave tem um LED (âmbar aceso na ativa), a miniatura do desenho, a alavanca (desce quando ativa) e o
 * nome gravado embaixo. Acessível como radiogroup: setas andam (com volta), só a ativa entra na tabulação.
 */
import { useRef, type KeyboardEvent, type ReactElement } from "react";
import { caminhoEngrenagem } from "@/lib/estudo/engrenagens";
import { C, LETRA } from "../estilo";
import { ESTILOS, ORDEM_ESTILOS, type EstiloMapa } from "./estilos";

const T = 22;
const tr = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
/** as miniaturas, desenhadas à mão (22 px) */
const ICONE: Record<EstiloMapa, ReactElement> = {
  engrenagens: <g {...tr}><path d="M6 2v18" opacity={0.5} /><path d={caminhoEngrenagem(8, 4.2)} transform="translate(6 6.5)" /><path d={caminhoEngrenagem(7, 3)} transform="translate(6 16)" strokeWidth={1.1} /><path d="M10.5 6.5h3l1.5 1.5h5M9 16h3l1.5-1.5h6.5" /></g>,
  circuito: <g {...tr}><circle cx={5} cy={11} r={3} /><path d="M8 11h3l2-4h3M11 11l2 4h3" /><rect x={16} y={5} width={4} height={3} rx={1} /><rect x={16} y={14} width={4} height={3} rx={1} /></g>,
  bolhas: <g {...tr}><circle cx={11} cy={11} r={9} strokeDasharray="2 2" /><circle cx={8} cy={9} r={3.5} /><circle cx={14.5} cy={12} r={2.5} /><circle cx={9.5} cy={15} r={1.8} /></g>,
  aneis: <g {...tr}><circle cx={11} cy={11} r={3} /><path d="M11 3a8 8 0 0 1 8 8M3 11a8 8 0 0 1 5-7.4M11 19a8 8 0 0 1-7.4-5" /><path d="M11 6a5 5 0 0 1 5 5" /></g>,
  grafo: <g {...tr}><path d="M11 11L5 5M11 11l7-3M11 11l-4 7M11 11l6 6" /><circle cx={11} cy={11} r={2.4} /><circle cx={5} cy={5} r={1.6} /><circle cx={18} cy={8} r={1.6} /><circle cx={7} cy={18} r={1.6} /><circle cx={17} cy={17} r={1.6} /></g>,
  torres: <g {...tr}><path d="M4 15l5-2.5 5 2.5-5 2.5z M4 15v-4l5-2.5 5 2.5v4 M9 17.5v-4" /><path d="M13 9l4-2 4 2-4 2z M13 9V5l4-2 4 2v4" /></g>,
  linha: <g {...tr}><path d="M3 4v15" opacity={0.5} /><rect x={4} y={5} width={7} height={3} rx={1} /><rect x={8} y={10} width={9} height={3} rx={1} /><rect x={12} y={15} width={7} height={3} rx={1} /><path d="M14 3v17" strokeDasharray="1.5 1.5" /></g>,
  constelacao: <g {...tr}><path d="M4 15l5-8 5 5 5-7" opacity={0.6} /><circle cx={4} cy={15} r={1.6} fill="currentColor" /><circle cx={9} cy={7} r={1.4} fill="currentColor" /><circle cx={14} cy={12} r={1.8} fill="currentColor" /><circle cx={19} cy={5} r={1.3} fill="currentColor" /></g>,
};

const PARAFUSO = (pos: string) => (
  <span aria-hidden className={`absolute ${pos} grid h-[7px] w-[7px] place-items-center rounded-full`} style={{ background: "radial-gradient(circle at 35% 35%, #5d7a96, #1c3550)" }}>
    <i className="block h-px w-[5px] rotate-45" style={{ background: "#0a1a2c" }} />
  </span>
);

export default function SeletorEstilo({ valor, onChange }: { valor: EstiloMapa; onChange: (e: EstiloMapa) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const ir = (i: number) => {
    const n = ORDEM_ESTILOS.length, k = ((i % n) + n) % n;
    onChange(ORDEM_ESTILOS[k]);
    refs.current[k]?.focus();
  };
  const tecla = (i: number) => (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); ir(i + 1); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); ir(i - 1); }
    else if (e.key === "Home") { e.preventDefault(); ir(0); }
    else if (e.key === "End") { e.preventDefault(); ir(ORDEM_ESTILOS.length - 1); }
  };
  return (
    <div className="relative rounded-[10px] px-3 pb-2 pt-2.5" style={{ background: "linear-gradient(180deg,#0c2c4c,#071c33)", border: `1px solid ${C.fio}`, boxShadow: "inset 0 1px 0 rgba(255,255,255,.06), inset 0 -8px 16px rgba(0,0,0,.25)", fontFamily: LETRA }}>
      {PARAFUSO("left-1.5 top-1.5")}{PARAFUSO("right-1.5 top-1.5")}{PARAFUSO("left-1.5 bottom-1.5")}{PARAFUSO("right-1.5 bottom-1.5")}
      <div className="mb-1.5 text-center text-[9px] uppercase tracking-[.22em]" style={{ color: C.apagado }}>Painel de visão</div>
      <div role="radiogroup" aria-label="Estilo do mapa" className="flex gap-1.5 overflow-x-auto pb-0.5">
        {ORDEM_ESTILOS.map((k, i) => {
          const on = k === valor;
          return (
            <button key={k} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={on} aria-label={ESTILOS[k].nome}
              tabIndex={on ? 0 : -1} onClick={() => onChange(k)} onKeyDown={tecla(i)}
              className="z-foco group flex w-[66px] shrink-0 flex-col items-center gap-1 rounded-[7px] px-1 pb-1.5 pt-1.5 transition-colors"
              style={{ background: on ? "rgba(255,211,107,.08)" : "rgba(127,224,255,.03)", border: `1px solid ${on ? "rgba(255,211,107,.55)" : C.linha}` }}>
              {/* LED */}
              <span aria-hidden className="h-[7px] w-[7px] rounded-full transition-all" style={on
                ? { background: C.ambar, boxShadow: `0 0 6px 1px ${C.ambar}` }
                : { background: "#0b2238", boxShadow: "inset 0 0 0 1px rgba(127,224,255,.3)" }} />
              {/* miniatura */}
              <svg aria-hidden width={T} height={T} viewBox="0 0 22 22" style={{ color: on ? C.ambarTexto : C.traco, opacity: on ? 1 : 0.75 }}>{ICONE[k]}</svg>
              {/* alavanca */}
              <span aria-hidden className="relative h-[24px] w-[13px] rounded-full" style={{ background: "#051425", boxShadow: "inset 0 1px 3px rgba(0,0,0,.7)", border: `1px solid ${on ? "rgba(255,211,107,.4)" : "rgba(127,224,255,.18)"}` }}>
                <span className="absolute left-1/2 h-[11px] w-[11px] -translate-x-1/2 rounded-full transition-all duration-200 motion-reduce:transition-none"
                  style={{ top: on ? 11 : 1, background: on ? `radial-gradient(circle at 35% 30%, #fff3c4, ${C.ambar} 60%, #b8862a)` : "radial-gradient(circle at 35% 30%, #d9ecf7, #7f9bb3 60%, #3e5a73)", boxShadow: "0 1px 2px rgba(0,0,0,.6)" }} />
              </span>
              <span className="text-center text-[9.5px] leading-[1.1]" style={{ color: on ? C.ambarTexto : C.suave }}>{ESTILOS[k].nome}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
