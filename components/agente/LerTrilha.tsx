"use client";
/** Ler a trilha de uma tarefa (lib/agent/lerTrilha): onde o tempo foi, onde parou e a comparação de duas. Fechado por padrão. */
import { useMemo, useState } from "react";
import { analisarTrilha, compararTrilhas, lerTrilha, resumoDaTrilha, tempo, type Leitura } from "@/lib/agent/lerTrilha";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const ler = (t: string): Leitura | { erro: string } | null => { if (!t.trim()) return null; const r = lerTrilha(t); return "erro" in r && !("passos" in r) ? r : analisarTrilha(r); };
export default function LerTrilha() {
  const [a, setA] = useState(""), [b, setB] = useState("");
  const la = useMemo(() => ler(a), [a]), lb = useMemo(() => ler(b), [b]);
  const comp = la && lb && "fases" in la && "fases" in lb ? compararTrilhas(la, lb) : null;
  return (
    <details data-ler-trilha>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Ler a trilha de uma tarefa</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole a trilha exportada do console da orquestra. A leitura mostra para onde foi o tempo, os passos mais lentos e onde a tarefa parou. Com uma segunda trilha, compara as duas.</p>
      <div className="mt-3 grid max-w-4xl gap-3 sm:grid-cols-2">
        <label className={rot}>Trilha<textarea value={a} onChange={(e) => setA(e.target.value)} rows={6} spellCheck={false} className={`${campo} font-mono text-[12px]`} /></label>
        <label className={rot}>Segunda trilha, para comparar<textarea value={b} onChange={(e) => setB(e.target.value)} rows={6} spellCheck={false} className={`${campo} font-mono text-[12px]`} /></label>
      </div>
      {la && "erro" in la && !("fases" in la) ? <p role="alert" className="mt-3 text-sm text-slate-600 dark:text-white/60">{la.erro}</p> : null}
      {la && "fases" in la ? (
        <div className="mt-3 max-w-4xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{resumoDaTrilha(la)}</p>
          {la.parou ? <p data-parou className="mt-2 text-rose-700 dark:text-rose-300">Parou no passo {la.parou.n} ({la.parou.fase}): {la.parou.rotulo}{la.trilha.erro ? `. Erro: ${la.trilha.erro}` : ""}</p> : null}
          {la.avisos.length ? <ul data-avisos className="mt-2 list-disc space-y-1 pl-5 text-amber-700 dark:text-amber-300">{la.avisos.map((x) => <li key={x}>{x}</li>)}</ul> : null}
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div><p className="text-[13px] text-slate-600 dark:text-white/60">Tempo por fase</p>
              <ul data-fases className="mt-1 space-y-1">{la.fases.map((f) => <li key={f.fase}><span className="flex justify-between gap-3"><span>{f.fase} <span className="text-[12px] text-slate-600 dark:text-white/60">{f.passos} {f.passos === 1 ? "passo" : "passos"}</span></span><span className="tabular-nums">{tempo(f.ms)}</span></span><span aria-hidden className="mt-0.5 block h-1 rounded bg-slate-200 dark:bg-white/10"><span className="block h-1 rounded bg-cyan-500" style={{ width: `${Math.max(1, Math.round(f.parte * 100))}%` }} /></span></li>)}</ul>
            </div>
            <div><p className="text-[13px] text-slate-600 dark:text-white/60">Passos mais lentos</p>
              <ol data-lentos className="mt-1 space-y-1">{la.lentos.map((p) => <li key={p.n} className="flex justify-between gap-3"><span>{p.n}. {p.rotulo}{p.agente ? <span className="text-[12px] text-slate-600 dark:text-white/60"> {p.agente}</span> : null}</span><span className="tabular-nums">{tempo(p.ms)}</span></li>)}</ol>
            </div>
          </div>
          {lb && "erro" in lb && !("fases" in lb) ? <p role="alert" className="mt-3 text-slate-600 dark:text-white/60">Segunda trilha: {lb.erro}</p> : null}
          {comp ? (
            <div data-comparacao className="mt-4">
              <p className="font-semibold text-slate-900 dark:text-white">{comp.frase}</p>
              <ul className="mt-1 space-y-1">{comp.fases.map((f) => <li key={f.fase} className="flex justify-between gap-3"><span>{f.fase}</span><span className="tabular-nums">{tempo(f.a)} para {tempo(f.b)}</span></li>)}</ul>
            </div>
          ) : null}
          <p className="mt-3 text-[13px] text-slate-600 dark:text-white/60">A duração de cada passo é o intervalo até o evento seguinte. A leitura não roda a tarefa de novo, e duas corridas diferentes variam por conta da rede e do modelo: uma comparação só não prova melhora.</p>
        </div>
      ) : null}
    </details>
  );
}
