"use client";
/** A peça dá para fabricar? (lib/cad/fabricabilidade). Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { CAMPOS, NOME_DO_PROCESSO, conferirFabricabilidade, fabricabilidadeEmTexto, resumoDaFabricabilidade, type Estado, type Medidas, type ProcessoDeFabricacao } from "@/lib/cad/fabricabilidade";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const MARCA: Record<Estado, string> = { ok: "Passa", aviso: "Atenção", falha: "Impede" };
const COR: Record<Estado, string> = { ok: "text-emerald-700 dark:text-emerald-300", aviso: "text-amber-700 dark:text-amber-300", falha: "text-rose-700 dark:text-rose-300" };
const num = (s: string): number | undefined => { const x = Number(s.replace(",", ".")); return s.trim() && Number.isFinite(x) ? x : undefined; };
export default function Fabricabilidade() {
  const [processo, setProcesso] = useState<ProcessoDeFabricacao>("impressao"), [textos, setTextos] = useState<Record<string, string>>({}), [recado, setRecado] = useState("");
  const medidas = useMemo(() => { const m: Medidas = {}; for (const c of CAMPOS[processo]) m[c.id] = num(textos[`${processo}.${c.id}`] ?? ""); return m; }, [processo, textos]);
  const itens = useMemo(() => conferirFabricabilidade(processo, medidas), [processo, medidas]);
  const copiar = async () => { try { await navigator.clipboard.writeText(fabricabilidadeEmTexto(processo, itens)); setRecado("Conferência copiada."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-fabricabilidade>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">A peça dá para fabricar?</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Escolha o processo e preencha as medidas críticas que você tem. Cada regra diz se passa, se pede atenção ou se impede a fabricação, com o conserto.</p>
      <label className={`${rot} mt-3 max-w-xs`}>Processo<select value={processo} onChange={(e) => { setProcesso(e.target.value as ProcessoDeFabricacao); setRecado(""); }} className={campo}>{(Object.keys(NOME_DO_PROCESSO) as ProcessoDeFabricacao[]).map((p) => <option key={p} value={p}>{NOME_DO_PROCESSO[p]}</option>)}</select></label>
      <div className="mt-3 grid max-w-4xl gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CAMPOS[processo].map((c) => <label key={c.id} className={rot}>{c.rotulo} ({c.unidade})<input value={textos[`${processo}.${c.id}`] ?? ""} onChange={(e) => setTextos((t) => ({ ...t, [`${processo}.${c.id}`]: e.target.value }))} inputMode="decimal" className={campo} /></label>)}
      </div>
      <div className="mt-3 max-w-4xl text-sm text-slate-700 dark:text-white/75">
        <p role="status" className="font-semibold text-slate-900 dark:text-white">{resumoDaFabricabilidade(itens)}</p>
        {itens.length ? (
          <>
            <ul data-regras className="mt-2 space-y-2">{itens.map((i) => <li key={i.regra} data-estado={i.estado}><span className={`font-semibold ${COR[i.estado]}`}>{MARCA[i.estado]}.</span> {i.texto}{i.conserto ? <span className="block text-[13px]">Conserto: {i.conserto}</span> : null}</li>)}</ul>
            <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar a conferência</button>
            <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">São valores de referência de oficina: cada máquina e cada material tem os seus. É triagem das medidas que você digitou; não lê o modelo 3D nem substitui o aceite de quem vai fabricar.</p>
          </>
        ) : null}
      </div>
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
