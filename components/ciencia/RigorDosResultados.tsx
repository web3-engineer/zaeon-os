"use client";
/** Rigor dos resultados de um texto (lib/scholar/rigorDosResultados). Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { CONSELHO, NOME, NOME_DO_AVISO, resumoDoRigor, rigorDosResultados, rigorEmTexto, type TipoDeAchado } from "@/lib/scholar/rigorDosResultados";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const DESENHO = { experimental: "O texto descreve um estudo com sorteio ou grupo controle.", observacional: "O texto descreve um estudo observacional (sem sorteio nem grupo controle).", indefinido: "O texto não diz que tipo de estudo é; por isso a conferência de causa não foi feita." } as const;
export default function RigorDosResultados() {
  const [texto, setTexto] = useState(""), [recado, setRecado] = useState("");
  const r = useMemo(() => (texto.trim() ? rigorDosResultados(texto) : null), [texto]);
  const copiar = async () => { if (!r) return; try { await navigator.clipboard.writeText(rigorEmTexto(r)); setRecado("Conferência copiada."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-rigor-dos-resultados>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">O texto promete mais do que os resultados mostram?</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole os resultados e a discussão. A leitura aponta as frases que afirmam causa sem desenho que sustente, significância sem tamanho do efeito, quase significância, afirmação absoluta e amostra pequena.</p>
      <label className={`${rot} mt-3 max-w-4xl`}>Resultados e discussão<textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={7} className={campo} /></label>
      {r ? (
        <div className="mt-3 max-w-4xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{resumoDoRigor(r)}</p>
          <p data-desenho className="mt-1 text-[13px]">{DESENHO[r.desenho]}</p>
          {(Object.keys(NOME) as TipoDeAchado[]).map((t) => { const as = r.achados.filter((a) => a.tipo === t); return as.length ? (
            <div key={t} data-achado={t} className="mt-2"><p className="text-[13px] font-semibold text-slate-900 dark:text-white">{NOME[t]} ({as.length})</p><p className="text-[13px]">{CONSELHO[t]}</p><ul className="mt-1 list-disc space-y-1 pl-5">{as.map((a, i) => <li key={i}>“{a.frase}”</li>)}</ul></div>
          ) : null; })}
          {r.avisos.length ? <ul data-avisos className="mt-2 list-disc space-y-1 pl-5 text-amber-700 dark:text-amber-300">{r.avisos.map((a) => <li key={a}>{NOME_DO_AVISO[a]}</li>)}</ul> : null}
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar a conferência</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">É triagem por palavras, para você reler a frase: não julga se a conclusão está certa, e uma frase bem escrita pode ser apontada. Não confere as contas nem se o teste estatístico era o adequado.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
