"use client";
/** Conferência de código de experimento: a pessoa cola o código e vê o que faz o resultado não valer (métrica escrita à mão,
 *  ajuste no teste, sorteio sem semente…). Lido no aparelho (lib/scholar/conferirExperimento); nada é enviado nem rodado. Fechado por padrão. */
import { useDeferredValue, useMemo, useState } from "react";
import { NOME_REGRA, conferenciaEmMarkdown, conferirExperimento, type Gravidade } from "@/lib/scholar/conferirExperimento";

const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function ConferirExperimento() {
  const [codigo, setCodigo] = useState(""), d = useDeferredValue(codigo), [recado, setRecado] = useState("");
  const c = useMemo(() => (d.trim() ? conferirExperimento(d) : null), [d]);
  const copiar = async () => { if (!c) return; try { await navigator.clipboard.writeText(conferenciaEmMarkdown(c)); setRecado("Conferência copiada."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-conferir-experimento>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Conferência de código de experimento</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole o código do experimento, em Python. Eu aponto o que faz o resultado não valer: número de métrica escrito à mão, ajuste em cima dos dados de teste, sorteio sem semente, erro ignorado.</p>
      <label className="mt-3 flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Código
        <textarea value={codigo} onChange={(e) => setCodigo(e.target.value)} rows={9} spellCheck={false} className="w-full max-w-3xl rounded border border-slate-300 bg-transparent px-2 py-1 font-mono text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60" />
      </label>
      {c ? (
        <div className="mt-3 max-w-3xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className={c.bloqueios ? "font-semibold text-red-700 dark:text-red-300" : c.atencoes ? "font-semibold text-amber-700 dark:text-amber-300" : "font-semibold text-emerald-700 dark:text-emerald-300"}>{c.bloqueios ? `${c.bloqueios} ${c.bloqueios === 1 ? "ponto barra" : "pontos barram"} o resultado${c.atencoes ? `; ${c.atencoes} ${c.atencoes === 1 ? "pede" : "pedem"} atenção` : ""}.` : c.atencoes ? `Nada barra o resultado; ${c.atencoes} ${c.atencoes === 1 ? "ponto pede" : "pontos pedem"} atenção.` : `Li ${c.linhas} ${c.linhas === 1 ? "linha" : "linhas"} e não achei nenhum dos problemas que procuro.`}{c.cortado ? " O código é longo; li só o começo." : ""}</p>
          {(["bloqueia", "atencao"] as Gravidade[]).map((g) => { const as = c.achados.filter((a) => a.gravidade === g); return as.length ? (
            <section key={g} data-gravidade={g} className="mt-3"><h3 className="font-semibold text-slate-900 dark:text-white">{g === "bloqueia" ? "Barram o resultado" : "Pedem atenção"}</h3>
              <ul className="mt-1 flex flex-col gap-2">{as.map((a) => <li key={`${a.linha}:${a.regra}`}><span className="font-semibold text-slate-900 dark:text-white">Linha {a.linha}, {NOME_REGRA[a.regra].toLowerCase()}:</span> {a.porque}.<code className="mt-0.5 block overflow-auto whitespace-pre rounded bg-slate-100 px-2 py-1 text-[13px] text-slate-800 dark:bg-white/5 dark:text-white/80">{a.trecho}</code></li>)}</ul>
            </section>) : null; })}
          {c.achados.length ? <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar a conferência</button> : null}
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">É leitura de padrões no texto. O código não foi rodado, e passar aqui não prova que o experimento está certo.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
