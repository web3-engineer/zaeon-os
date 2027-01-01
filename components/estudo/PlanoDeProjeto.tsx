"use client";
/** Plano de projeto por marcos (lib/estudo/planoDeProjeto). Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { NOME_DO_PAPEL, NOME_DO_TIPO, dataBr, planoDeProjeto, planoEmMarkdown, resumoDoPlano, type Papel, type Tipo } from "@/lib/estudo/planoDeProjeto";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
export default function PlanoDeProjeto() {
  const [titulo, setTitulo] = useState(""), [tipo, setTipo] = useState<Tipo>("software"), [papel, setPapel] = useState<Papel>("construcao"), [inicio, setInicio] = useState(""), [semanas, setSemanas] = useState("8"), [horas, setHoras] = useState("5"), [recado, setRecado] = useState("");
  const comecou = Boolean(titulo.trim() || inicio);
  const r = useMemo(() => (comecou ? planoDeProjeto({ titulo, tipo, papel, inicio, semanas: Number(semanas), horasPorSemana: Number(horas.replace(",", ".")) }) : null), [comecou, titulo, tipo, papel, inicio, semanas, horas]);
  const copiar = async () => { if (!r || "erro" in r) return; try { await navigator.clipboard.writeText(planoEmMarkdown(r, papel)); setRecado("Plano copiado."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-plano-de-projeto>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Plano de projeto por marcos</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Diga o projeto, o seu papel e o tempo que você tem. Sai o plano em cinco marcos com data, a entrega de cada um e o que conta como pronto.</p>
      <div className="mt-3 grid max-w-4xl gap-3 sm:grid-cols-3">
        <label className={`${rot} sm:col-span-3`}>Nome do projeto<input value={titulo} onChange={(e) => setTitulo(e.target.value)} className={campo} /></label>
        <label className={rot}>Tipo de projeto<select value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)} className={campo}>{(Object.keys(NOME_DO_TIPO) as Tipo[]).map((t) => <option key={t} value={t}>{NOME_DO_TIPO[t]}</option>)}</select></label>
        <label className={rot}>Seu papel<select value={papel} onChange={(e) => setPapel(e.target.value as Papel)} className={campo}>{(Object.keys(NOME_DO_PAPEL) as Papel[]).map((p) => <option key={p} value={p}>{NOME_DO_PAPEL[p]}</option>)}</select></label>
        <label className={rot}>Começa em<input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className={campo} /></label>
        <label className={rot}>Semanas até a entrega<input type="number" min={5} max={52} value={semanas} onChange={(e) => setSemanas(e.target.value)} className={campo} /></label>
        <label className={rot}>Horas por semana<input inputMode="decimal" value={horas} onChange={(e) => setHoras(e.target.value)} className={campo} /></label>
      </div>
      {r && "erro" in r ? <p role="alert" className="mt-3 text-sm text-slate-600 dark:text-white/60">{r.erro}</p> : null}
      {r && "marcos" in r ? (
        <div className="mt-4 max-w-4xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{resumoDoPlano(r)}</p>
          {r.avisos.length ? <ul data-avisos className="mt-2 list-disc space-y-1 pl-5 text-amber-700 dark:text-amber-300">{r.avisos.map((a) => <li key={a}>{a}</li>)}</ul> : null}
          <ol data-marcos className="mt-3 space-y-3">
            {r.marcos.map((m) => (
              <li key={m.n}>
                <p className="font-semibold text-slate-900 dark:text-white">{m.n}. {m.nome} <span className="font-normal text-[13px] text-slate-600 dark:text-white/60">{dataBr(m.de)} a {dataBr(m.ate)}, {m.semanas} {m.semanas === 1 ? "semana" : "semanas"}, {String(m.horas).replace(".", ",")} h</span></p>
                <p>Entrega: {m.entrega}</p><p>Pronto quando: {m.pronto}</p><p>Seu papel: {m.papel}</p>
              </li>
            ))}
          </ol>
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar o plano</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Os marcos vêm de um molde por tipo de projeto: é um esqueleto para ajustar, não um plano feito sob medida.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
