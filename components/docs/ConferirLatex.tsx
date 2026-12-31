"use client";
/** Conferência de LaTeX e BibTeX enquanto se escreve: a lista do que quebraria a compilação, com a linha.
 *  Tudo é feito no aparelho (lib/docs/conferirLatex); nada é enviado nem compilado. Fechada por padrão. */
import { useDeferredValue, useMemo, useState } from "react";
import { conferirLatex } from "@/lib/docs/conferirLatex";

const caixa = "w-full rounded border border-slate-300 bg-transparent px-2 py-1 font-mono text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export default function ConferirLatex() {
  const [tex, setTex] = useState(""), [bib, setBib] = useState("");
  const texD = useDeferredValue(tex), bibD = useDeferredValue(bib);
  const r = useMemo(() => (texD.trim() || bibD.trim() ? conferirLatex(texD, bibD) : null), [texD, bibD]);
  const graves = r ? r.achados.filter((a) => a.grave).length : 0, avisos = r ? r.achados.length - graves : 0;
  return (
    <details data-conferir-latex>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Conferência de LaTeX e BibTeX</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole o texto em LaTeX e, se tiver, a bibliografia. A lista mostra o que quebraria a compilação ou sairia com interrogação no PDF, com a linha.</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className={rot}>Texto em LaTeX<textarea value={tex} onChange={(e) => setTex(e.target.value)} rows={10} spellCheck={false} className={caixa} /></label>
        <label className={rot}>Bibliografia em BibTeX (opcional)<textarea value={bib} onChange={(e) => setBib(e.target.value)} rows={10} spellCheck={false} className={caixa} /></label>
      </div>
      {r ? (
        <div className="mt-3 text-sm">
          <p role="status" className={graves ? "text-red-700 dark:text-red-300" : avisos ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-300"}>
            {graves ? `${plural(graves, "problema", "problemas")} que ${graves === 1 ? "quebra" : "quebram"} a compilação${avisos ? ` e ${plural(avisos, "aviso", "avisos")}` : ""}.` : avisos ? `Nada quebra a compilação; ${plural(avisos, "aviso", "avisos")}.` : "Não achei nada que quebre a compilação."}
          </p>
          {r.achados.length ? (
            <ul data-achados className="mt-2 flex flex-col gap-1">
              {r.achados.map((a, i) => (
                <li key={i} className="flex gap-2 text-slate-700 dark:text-white/75">
                  <span className="w-36 shrink-0 font-mono text-[12px] text-slate-500 dark:text-white/50">{a.onde === "tex" ? "texto" : "bibliografia"}, linha {a.linha}</span>
                  <span><span className={a.grave ? "font-semibold text-red-700 dark:text-red-300" : "font-semibold text-amber-700 dark:text-amber-300"}>{a.grave ? "Quebra" : "Aviso"}:</span> {a.texto}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Lidos: {plural(r.contagem.ambientes, "ambiente", "ambientes")}, {plural(r.contagem.rotulos, "rótulo", "rótulos")}, {plural(r.contagem.referencias, "referência", "referências")}, {plural(r.contagem.citacoes, "citação", "citações")}{bibD.trim() ? `, ${plural(r.contagem.entradas, "entrada", "entradas")} na bibliografia` : ""}. Esta conferência lê o texto, não compila: comando de pacote que não existe ou erro de digitação num comando só o compilador acusa.</p>
        </div>
      ) : null}
    </details>
  );
}
