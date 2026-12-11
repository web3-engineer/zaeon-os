"use client";
/**
 * SeletorEstilo — o estilo do mapa num BOTÃO ("Visão") no cabeçalho do mapa (dez/2026, pedido do dono: o painel de
 * interruptores sempre à vista saiu). O botão abre a lista dos estilos, com a miniatura e o nome de cada um.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from "react";
import { caminhoEngrenagem } from "@/lib/estudo/engrenagens";
import { C, LETRA } from "../estilo";
import { ESTILOS, ORDEM_ESTILOS, type EstiloMapa } from "./estilos";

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

/**
 * Um botão só ("Visão"), que abre a lista dos estilos e fecha ao escolher (Esc e clique fora também fecham).
 * A lista é um radiogroup: setas andam (com volta), só a ativa entra na tabulação.
 */
export default function SeletorEstilo({ valor, onChange }: { valor: EstiloMapa; onChange: (e: EstiloMapa) => void }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const fechar = (foco = true) => { setAberto(false); if (foco) botao.current?.focus(); };
  useEffect(() => {
    if (!aberto) return;
    refs.current[ORDEM_ESTILOS.indexOf(valor)]?.focus();
    const fora = (e: MouseEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
    // só ao abrir: trocar o estilo com as setas não pode roubar o foco
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);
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
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar(); }
  };
  return (
    <div ref={caixa} className="relative">
      <button ref={botao} type="button" aria-haspopup="true" aria-expanded={aberto} title={`Visão: ${ESTILOS[valor].nome}`} onClick={() => setAberto((v) => !v)}
        className="z-foco flex items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[12.5px]" style={{ borderColor: C.fio, color: C.suave }}>
        <svg aria-hidden width={16} height={16} viewBox="0 0 22 22" style={{ color: C.traco }}>{ICONE[valor]}</svg>
        Visão
      </button>
      {aberto && (
        <div role="radiogroup" aria-label="Estilo do mapa" className="absolute right-0 top-full z-30 mt-1 w-[200px] rounded-[6px] border p-1" style={{ borderColor: C.fio, background: C.folha, boxShadow: "0 8px 24px rgba(0,0,0,.35)" }}>
          {ORDEM_ESTILOS.map((k, i) => {
            const on = k === valor;
            return (
              <button key={k} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={on} aria-label={ESTILOS[k].nome}
                tabIndex={on ? 0 : -1} onClick={() => { onChange(k); fechar(); }} onKeyDown={tecla(i)}
                className="z-foco flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left text-[13px] hover:bg-black/5 dark:hover:bg-white/5"
                style={{ color: on ? C.ambarTexto : C.tinta, fontFamily: LETRA }}>
                <svg aria-hidden width={18} height={18} viewBox="0 0 22 22" style={{ color: on ? C.ambarTexto : C.traco }}>{ICONE[k]}</svg>
                {ESTILOS[k].nome}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
