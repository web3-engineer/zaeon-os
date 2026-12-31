"use client";
/** Trabalho paralelo em worktrees: as tarefas e os arquivos de cada uma viram rodadas sem colisão e os comandos
 *  `git worktree add` (lib/agent/worktreesParalelos). Só monta o plano; não cria nada. Fechado por padrão. */
import { useMemo, useState } from "react";
import { planoDeWorktrees, planoEmTexto } from "@/lib/agent/worktreesParalelos";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function WorktreesParalelos() {
  const [texto, setTexto] = useState(""), [base, setBase] = useState("main"), [prefixo, setPrefixo] = useState("agente"), [pasta, setPasta] = useState(""), [recado, setRecado] = useState("");
  const p = useMemo(() => (texto.trim() ? planoDeWorktrees(texto, { base, prefixo, pasta }) : null), [texto, base, prefixo, pasta]), saida = p && p.tarefas.length ? planoEmTexto(p) : "";
  const copiar = async () => { try { await navigator.clipboard.writeText(saida); setRecado("Comandos copiados."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-worktrees-paralelos>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Agentes em paralelo sem colisão</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para pôr vários agentes de código no mesmo repositório, cada um na sua cópia de trabalho. Liste as tarefas e onde cada uma mexe; eu separo o que pode correr junto do que precisa esperar e monto os comandos.</p>
      <label className={`${rot} mt-3`}>Tarefas, uma por linha: nome: arquivos ou pastas, separados por vírgula
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={5} spellCheck={false} className={`${campo} w-full max-w-2xl font-mono`} />
      </label>
      <div className="mt-2 flex flex-wrap items-end gap-4">
        <label className={rot}>Ramo base<input value={base} onChange={(e) => setBase(e.target.value)} maxLength={80} className={`${campo} w-36 font-mono`} /></label>
        <label className={rot}>Prefixo dos ramos<input value={prefixo} onChange={(e) => setPrefixo(e.target.value)} maxLength={80} className={`${campo} w-36 font-mono`} /></label>
        <label className={rot}>Nome da pasta do repositório<input value={pasta} onChange={(e) => setPasta(e.target.value)} maxLength={60} className={`${campo} w-44 font-mono`} /></label>
      </div>
      {texto.trim() && (!p || !p.tarefas.length) ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">Não reconheci nenhuma tarefa. Escreva como: api: app/api/, lib/db.ts</p> : null}
      {p && p.tarefas.length ? (
        <div className="mt-3 max-w-3xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{p.tarefas.length} {p.tarefas.length === 1 ? "tarefa" : "tarefas"} em {p.rodadas.length} {p.rodadas.length === 1 ? "rodada" : "rodadas"}; {p.colisoes.length ? `${p.colisoes.length} ${p.colisoes.length === 1 ? "par mexe" : "pares mexem"} no mesmo lugar.` : "nenhuma mexe no mesmo lugar que outra."}</p>
          <ol data-rodadas className="mt-2 list-decimal pl-6">{p.rodadas.map((r, i) => <li key={r.join("|")}>{r.join(", ")}{i ? " (depois de juntar a rodada anterior ao ramo base)" : r.length > 1 ? " (podem correr juntas)" : ""}</li>)}</ol>
          {p.colisoes.length ? <section className="mt-2" data-colisoes><h3 className="font-semibold text-slate-900 dark:text-white">Mexem no mesmo lugar</h3><ul className="mt-1 list-disc pl-5">{p.colisoes.map((c) => <li key={`${c.a}|${c.b}`}>{c.a} e {c.b}: <span className="font-mono text-[13px]">{c.onde.join(", ")}</span></li>)}</ul></section> : null}
          {p.avisos.length ? <ul data-avisos className="mt-2 list-disc pl-5 text-[13px] text-amber-700 dark:text-amber-300">{p.avisos.map((a) => <li key={a}>{a}</li>)}</ul> : null}
          <pre data-comandos className="mt-3 max-h-72 overflow-auto rounded border border-slate-200 p-2 font-mono text-[12px] text-slate-900 dark:border-white/10 dark:text-white">{saida}</pre>
          <button type="button" className={`${bt} mt-2`} onClick={() => void copiar()}>Copiar os comandos</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Eu só monto o plano: não crio as cópias nem inicio agente nenhum. A colisão é pelo que você declarou; se uma tarefa mexer fora do combinado, o conflito aparece na hora de juntar.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
