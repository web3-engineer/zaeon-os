"use client";
/** Oficina de hipótese (lib/scholar/oficinaDeHipotese): a pessoa preenche as partes e vê a forma conferida. Fechado por padrão. */
import { useMemo, useState } from "react";
import { NOME_DA_DIRECAO, conferirHipotese, hipoteseEmMarkdown, montarHipotese, resumoDaHipotese, type Direcao, type Hipotese } from "@/lib/scholar/oficinaDeHipotese";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const VAZIA: Hipotese = { populacao: "", fator: "", comparacao: "", desfecho: "", medida: "", direcao: "aumenta" };
const CAMPOS: [keyof Omit<Hipotese, "direcao">, string][] = [["populacao", "Em quem ou em quê"], ["fator", "O fator (o que muda ou separa os grupos)"], ["comparacao", "Comparado com o quê"], ["desfecho", "O desfecho (o que você espera ver mudar)"], ["medida", "Como o desfecho é medido"]];
export default function OficinaDeHipotese() {
  const [h, setH] = useState<Hipotese>(VAZIA), [recado, setRecado] = useState("");
  const comecou = CAMPOS.some(([k]) => h[k].trim()), m = useMemo(() => montarHipotese(h), [h]), pontos = useMemo(() => conferirHipotese(h), [h]);
  const copiar = async () => { try { await navigator.clipboard.writeText(hipoteseEmMarkdown(h)); setRecado("Ficha copiada."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-oficina-de-hipotese>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Oficina de hipótese</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Preencha as partes. A oficina escreve a hipótese e a hipótese nula, diz que resultado a derrubaria e aponta o que ainda impede o teste.</p>
      <div className="mt-3 grid max-w-4xl gap-3 sm:grid-cols-2">
        {CAMPOS.map(([k, nome]) => <label key={k} className={rot}>{nome}<input value={h[k]} onChange={(e) => setH({ ...h, [k]: e.target.value })} className={campo} /></label>)}
        <label className={rot}>Para que lado<select value={h.direcao} onChange={(e) => setH({ ...h, direcao: e.target.value as Direcao })} className={campo}>{(Object.keys(NOME_DA_DIRECAO) as Direcao[]).map((d) => <option key={d} value={d}>{NOME_DA_DIRECAO[d]}</option>)}</select></label>
      </div>
      {comecou ? (
        <div className="mt-4 max-w-4xl text-sm text-slate-700 dark:text-white/75">
          {m ? (
            <dl data-frases className="space-y-2">
              {([["Hipótese", m.hipotese], ["Hipótese nula", m.nula], ["O que a derrubaria", m.derruba]] as const).map(([t, v]) => <div key={t}><dt className="text-[13px] text-slate-600 dark:text-white/60">{t}</dt><dd className="text-slate-900 dark:text-white">{v}</dd></div>)}
            </dl>
          ) : null}
          <p role="status" className="mt-3 font-semibold text-slate-900 dark:text-white">{resumoDaHipotese(pontos)}</p>
          {pontos.length ? <ul data-pontos className="mt-2 space-y-2">{pontos.map((p, i) => <li key={`${p.campo}-${i}`} data-grave={p.grave}><span className={p.grave ? "font-semibold text-rose-700 dark:text-rose-300" : "font-semibold text-amber-700 dark:text-amber-300"}>{p.texto}</span> {p.conserto}</li>)}</ul> : null}
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar a ficha</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">A oficina confere só a forma. Não diz se a hipótese é verdadeira, se é nova nem se o desenho do estudo consegue testá-la.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
