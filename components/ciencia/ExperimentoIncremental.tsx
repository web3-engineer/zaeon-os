"use client";
/** Experimento incremental: a grade de condições e as corridas já feitas viram a lista do que falta rodar, sem repetir o
 *  que está pronto (lib/scholar/experimentoIncremental). Conta feita no aparelho. Fechado por padrão. */
import { useMemo, useState } from "react";
import { corridaEmTexto, planoEmTexto, planoIncremental } from "@/lib/scholar/experimentoIncremental";

const campo = "w-full max-w-xl rounded border border-slate-300 bg-transparent px-2 py-1 font-mono text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function ExperimentoIncremental() {
  const [grade, setGrade] = useState(""), [feitas, setFeitas] = useState(""), [recado, setRecado] = useState("");
  const p = useMemo(() => (grade.trim() ? planoIncremental(grade, feitas) : null), [grade, feitas]);
  const copiar = async () => { if (!p) return; try { await navigator.clipboard.writeText(planoEmTexto(p)); setRecado("Plano copiado."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-experimento-incremental>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Experimento incremental</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para acrescentar condições a um experimento sem refazer o que já rodou. Descreva a grade e cole as corridas prontas; eu listo só o que falta.</p>
      <label className={`${rot} mt-3`}>Grade: um fator por linha, como lr: 0.1, 0.01
        <textarea value={grade} onChange={(e) => setGrade(e.target.value)} rows={4} spellCheck={false} className={campo} />
      </label>
      <label className={`${rot} mt-2`}>Corridas já feitas: uma por linha, como lr=0.1, lote=32
        <textarea value={feitas} onChange={(e) => setFeitas(e.target.value)} rows={4} spellCheck={false} className={campo} />
      </label>
      {grade.trim() && !p ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">Não reconheci a grade. Escreva um fator por linha, como: lr: 0.1, 0.01</p> : null}
      {p ? (
        <div className="mt-3 max-w-2xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">Grade de {p.total} {p.total === 1 ? "combinação" : "combinações"}: {p.feitas.length} {p.feitas.length === 1 ? "pronta" : "prontas"}{p.grande ? "." : `, ${p.faltam.length} ${p.faltam.length === 1 ? "falta" : "faltam"}.`}{p.repetidas ? ` ${p.repetidas} ${p.repetidas === 1 ? "corrida repetida foi contada" : "corridas repetidas foram contadas"} uma vez só.` : ""}</p>
          {p.assumidos.length || p.avisos.length ? <ul data-avisos className="mt-2 list-disc pl-5 text-[13px] text-amber-700 dark:text-amber-300">{p.assumidos.map((a) => <li key={a.fator}>{a.corridas} {a.corridas === 1 ? "corrida antiga não diz" : "corridas antigas não dizem"} o valor de {a.fator}; contei como {a.fator}={a.nivel}. Se não era esse o valor, escreva-o nas corridas.</li>)}{p.avisos.map((a) => <li key={a}>{a}</li>)}</ul> : null}
          {p.faltam.length ? <section className="mt-3" data-faltam><h3 className="font-semibold text-slate-900 dark:text-white">Falta rodar</h3><ol className="mt-1 max-h-72 list-decimal overflow-auto pl-6 font-mono text-[13px]">{p.faltam.map((c) => { const t = corridaEmTexto(c, p.fatores); return <li key={t}>{t}</li>; })}</ol></section> : !p.grande ? <p className="mt-2">Não falta nada: a grade inteira já foi rodada.</p> : null}
          {p.fora.length ? <section className="mt-3" data-fora><h3 className="font-semibold text-slate-900 dark:text-white">Fora da grade</h3><ul className="mt-1 list-disc pl-5">{p.fora.map((f) => <li key={f.linha}>Linha {f.linha}: <span className="font-mono text-[13px]">{f.texto}</span> ({f.motivo}).</li>)}</ul></section> : null}
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar o plano</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">É a conta das combinações. Ela não sabe se uma corrida antiga ainda vale depois de mudar o código ou os dados.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
