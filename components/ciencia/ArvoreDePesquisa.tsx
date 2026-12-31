"use client";
/** Árvore de pesquisa: a pergunta e as subperguntas em tópicos recuados são podadas por profundidade e largura e viram
 *  rodadas de busca, um nível por vez (lib/scholar/arvoreDePesquisa). Só planeja; não busca. Fechado por padrão. */
import { useMemo, useState } from "react";
import { LARG_MAX, MOTIVO, PARALELO_MAX, PROF_MAX, planoDaArvore, planoEmTexto } from "@/lib/scholar/arvoreDePesquisa";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function ArvoreDePesquisa() {
  const [texto, setTexto] = useState(""), [prof, setProf] = useState("2"), [larg, setLarg] = useState("3"), [par, setPar] = useState("3"), [recado, setRecado] = useState("");
  const p = useMemo(() => (texto.trim() ? planoDaArvore(texto, { profundidade: Number(prof), largura: Number(larg), paralelo: Number(par) }) : null), [texto, prof, larg, par]);
  const copiar = async () => { if (!p) return; try { await navigator.clipboard.writeText(planoEmTexto(p)); setRecado("Plano copiado."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  const num = (rotulo: string, v: string, set: (s: string) => void, max: number) => <label className={rot}>{rotulo}<input type="number" min={1} max={max} value={v} onChange={(e) => set(e.target.value)} className={`${campo} w-24`} /></label>;
  return (
    <details data-arvore-de-pesquisa>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Árvore de pesquisa</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para uma pesquisa que se desdobra em subperguntas não crescer sem controle. Escreva a pergunta e, recuadas embaixo dela, as subperguntas; eu corto pelo limite que você der e organizo as rodadas.</p>
      <label className={`${rot} mt-3`}>Perguntas, uma por linha; recue as subperguntas com espaços
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={7} spellCheck={false} className={`${campo} w-full max-w-2xl font-mono`} />
      </label>
      <div className="mt-2 flex flex-wrap items-end gap-4">{num("Profundidade (níveis abaixo da pergunta)", prof, setProf, PROF_MAX)}{num("Largura (subperguntas por pergunta)", larg, setLarg, LARG_MAX)}{num("Quantas por vez", par, setPar, PARALELO_MAX)}</div>
      {p ? (
        <div className="mt-3 max-w-2xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{p.mantidos.length} de {p.nos.length} {p.nos.length === 1 ? "pergunta fica" : "perguntas ficam"}, em {p.lotes.length} {p.lotes.length === 1 ? "rodada" : "rodadas"}.</p>
          {p.avisos.length ? <ul data-avisos className="mt-2 list-disc pl-5 text-[13px] text-amber-700 dark:text-amber-300">{p.avisos.map((a) => <li key={a}>{a}</li>)}</ul> : null}
          <ol data-rodadas className="mt-2 list-decimal pl-6">{p.lotes.map((lote) => <li key={lote[0].id}><span className="text-[13px] text-slate-600 dark:text-white/60">nível {lote[0].nivel}</span><ul className="list-none">{lote.map((n) => <li key={n.id}><span className="font-mono text-[13px]">{n.id}</span> {n.texto}</li>)}</ul></li>)}</ol>
          {p.cortados.length ? <section className="mt-2" data-cortados><h3 className="font-semibold text-slate-900 dark:text-white">Ficaram de fora</h3><ul className="mt-1 max-h-60 list-disc overflow-auto pl-5">{p.cortados.map((c) => <li key={c.no.id}><span className="font-mono text-[13px]">{c.no.id}</span> {c.no.texto} ({MOTIVO[c.motivo]})</li>)}</ul></section> : null}
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar o plano</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Eu organizo as perguntas que você escreveu. Não invento subperguntas nem faço as buscas.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
