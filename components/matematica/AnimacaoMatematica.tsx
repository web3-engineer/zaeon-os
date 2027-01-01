"use client";
/** Animação matemática: a pessoa escreve y = f(x, t) e vê a curva se mexer enquanto t corre. A fórmula é lida por um
 *  leitor próprio (lib/matematica/expressao, sem eval); nada sai do aparelho. Sai em SVG que se anima sozinho. */
import { useEffect, useMemo, useRef, useState } from "react";
import { lerExpressao } from "@/lib/matematica/expressao";
import { A, L, MARGEM, caixaDaAnimacao, caminho, conferirJanela, eixos, quadro, quadrosValidos, svgAnimado, todosOsQuadros } from "@/lib/matematica/animacao";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";

const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 disabled:opacity-50 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const campo = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "block text-xs font-semibold text-slate-600 dark:text-white/60";
const num = (s: string) => Number(s.trim().replace(",", "."));
const mostra = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const QUADROS_DO_ARQUIVO = 60;

export default function AnimacaoMatematica() {
  const [formula, setFormula] = useState("sen(x + t)");
  const [xMin, setXMin] = useState("-6"), [xMax, setXMax] = useState("6"), [tMin, setTMin] = useState("0"), [tMax, setTMax] = useState("6,28"), [segundos, setSegundos] = useState("6");
  const [u, setU] = useState(0), [tocando, setTocando] = useState(false);   // u = 0..1, a posição na animação
  const lida = useMemo(() => lerExpressao(formula, ["x", "t"]), [formula]);
  const janela = useMemo(() => ({ xMin: num(xMin), xMax: num(xMax), tMin: num(tMin), tMax: num(tMax) }), [xMin, xMax, tMin, tMax]);
  const dur = Math.max(0.5, Math.min(120, Number.isFinite(num(segundos)) ? num(segundos) : 6));
  const avisos = useMemo(() => [...(lida.ok ? [] : [lida.erro]), ...conferirJanela(janela)], [lida, janela]);
  const pronto = lida.ok && avisos.length === 0;
  // a caixa (os eixos) sai de uma amostra da animação inteira, para a curva não "pular" de escala
  const caixa = useMemo(() => (lida.ok && pronto ? caixaDaAnimacao(todosOsQuadros(lida.f, janela, 36), janela) : null), [lida, pronto, janela]);
  const t = janela.tMin + (janela.tMax - janela.tMin) * u;
  const d = useMemo(() => (lida.ok && pronto && caixa ? caminho(quadro(lida.f, janela, t), caixa) : ""), [lida, pronto, caixa, janela, t]);
  const usaT = lida.ok && lida.variaveis.includes("t"), parado = !usaT || janela.tMax === janela.tMin;

  const ultimo = useRef(0);
  useEffect(() => {
    if (!tocando || !pronto || parado) return;
    let id = 0; ultimo.current = 0;
    // o intervalo é medido AQUI, fora do atualizador: lá dentro ele seria lido depois de `ultimo` já ter andado
    const passo = (agora: number) => { const delta = ultimo.current ? (agora - ultimo.current) / 1000 / dur : 0; ultimo.current = agora; if (delta > 0) setU((v) => (v + Math.min(delta, 0.25)) % 1); id = requestAnimationFrame(passo); };
    id = requestAnimationFrame(passo); return () => cancelAnimationFrame(id);
  }, [tocando, pronto, parado, dur]);

  const baixar = () => {
    if (!lida.ok || !pronto) return;
    const svg = svgAnimado({ formula: formula.trim(), f: lida.f, janela, quadros: quadrosValidos(parado ? 2 : QUADROS_DO_ARQUIVO), segundos: dur }); if (!svg) return;
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })), a = document.createElement("a");
    a.href = url; a.download = nomeDoArquivo(`animacao ${formula.trim()}`, "svg"); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const e = caixa ? eixos(caixa) : null;
  return (
    <details data-animacao-matematica className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
      <summary className="cursor-pointer text-base font-semibold text-slate-900 dark:text-white">Animação matemática</summary>
      <p className="mt-2 text-sm text-slate-600 dark:text-white/65">Escreva y em função de x e de t. A curva se mexe enquanto t corre do início ao fim. Tudo é calculado aqui no aparelho.</p>
      <label className="mt-3 block"><span className={rot}>y =</span><input data-formula value={formula} onChange={(ev) => setFormula(ev.target.value)} maxLength={300} spellCheck={false} aria-label="Fórmula de y em função de x e t" className={`${campo} mt-1 font-mono`} /></label>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <label><span className={rot}>x de</span><input data-xmin value={xMin} onChange={(ev) => setXMin(ev.target.value)} inputMode="decimal" className={`${campo} mt-1`} /></label>
        <label><span className={rot}>até x</span><input data-xmax value={xMax} onChange={(ev) => setXMax(ev.target.value)} inputMode="decimal" className={`${campo} mt-1`} /></label>
        <label><span className={rot}>t de</span><input data-tmin value={tMin} onChange={(ev) => setTMin(ev.target.value)} inputMode="decimal" className={`${campo} mt-1`} /></label>
        <label><span className={rot}>até t</span><input data-tmax value={tMax} onChange={(ev) => setTMax(ev.target.value)} inputMode="decimal" className={`${campo} mt-1`} /></label>
        <label><span className={rot}>Duração (s)</span><input data-segundos value={segundos} onChange={(ev) => setSegundos(ev.target.value)} inputMode="decimal" className={`${campo} mt-1`} /></label>
      </div>
      {avisos.length > 0 && <ul data-avisos role="alert" className="mt-3 list-disc pl-5 text-sm text-amber-700 dark:text-amber-300">{avisos.map((a) => <li key={a}>{a}</li>)}</ul>}
      {pronto && !caixa && <p data-sem-valores role="status" className="mt-3 text-sm text-amber-700 dark:text-amber-300">A fórmula não tem valor em nenhum ponto desse intervalo de x.</p>}
      {pronto && caixa && (
        <>
          <svg data-desenho viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`Curva de y = ${formula} com t = ${mostra(t)}`} className="mt-3 w-full rounded-xl bg-[#0b1220]">
            {e?.y0 != null && <line x1={MARGEM} x2={L - MARGEM} y1={e.y0} y2={e.y0} stroke="#64748b" strokeWidth={1} />}
            {e?.x0 != null && <line y1={MARGEM} y2={A - MARGEM} x1={e.x0} x2={e.x0} stroke="#64748b" strokeWidth={1} />}
            <text x={MARGEM} y={A - 8} fill="#94a3b8" fontFamily="monospace" fontSize={11}>x de {mostra(caixa.xMin)} a {mostra(caixa.xMax)} · y de {mostra(caixa.yMin)} a {mostra(caixa.yMax)}</text>
            <path data-curva d={d} fill="none" stroke="#67e8f9" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className={bt} disabled={parado} onClick={() => setTocando((v) => !v)}>{tocando && !parado ? "Pausar" : "Tocar"}</button>
            <label className="flex min-w-[180px] flex-1 items-center gap-2 text-sm text-slate-700 dark:text-white/75"><span data-t className="w-24 font-mono">t = {mostra(t)}</span>
              <input type="range" min={0} max={1} step={0.001} value={u} disabled={parado} onChange={(ev) => { setTocando(false); setU(Number(ev.target.value)); }} aria-label="Posição de t" className="flex-1" /></label>
            <button type="button" className={bt} onClick={baixar}>Baixar animação (SVG)</button>
          </div>
          {!usaT && <p data-sem-t className="mt-2 text-sm text-slate-600 dark:text-white/60">A fórmula não usa t, então a curva fica parada. Ponha t na fórmula para ela se mexer.</p>}
        </>
      )}
    </details>
  );
}
