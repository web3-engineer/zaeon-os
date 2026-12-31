"use client";
/** Memória do projeto a partir do histórico do git: a pessoa roda um comando, cola a saída e recebe o texto para as
 *  instruções do agente. Lido no aparelho (lib/agent/memoriaDoProjeto); nada é enviado. Fechada por padrão. */
import { useDeferredValue, useMemo, useState } from "react";
import { COMANDO, lerGitLog, memoriaDoProjeto, memoriaEmTexto } from "@/lib/agent/memoriaDoProjeto";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";

const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function MemoriaDoProjeto() {
  const [log, setLog] = useState(""), d = useDeferredValue(log), [copiado, setCopiado] = useState("");
  const m = useMemo(() => (d.trim() ? memoriaDoProjeto(lerGitLog(d)) : null), [d]), texto = useMemo(() => (m ? memoriaEmTexto(m) : ""), [m]);
  const copiar = async (o: string, rotulo: string) => { try { await navigator.clipboard.writeText(o); setCopiado(rotulo); } catch { setCopiado("Não consegui copiar; selecione o texto e copie à mão."); } };
  const baixar = () => { const u = URL.createObjectURL(new Blob([texto], { type: "text/markdown;charset=utf-8" })), a = document.createElement("a"); a.href = u; a.download = nomeDoArquivo("memoria-do-projeto", "md"); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  return (
    <details data-memoria-do-projeto>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Memória do projeto a partir do git</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Rode o comando abaixo na pasta do repositório e cole a saída. Sai um resumo de como se trabalha ali, pronto para colar nas instruções do agente (CLAUDE.md ou AGENTS.md).</p>
      <pre className="mt-3 max-w-3xl overflow-x-auto rounded border border-slate-200 p-2 font-mono text-[12px] text-slate-900 dark:border-white/10 dark:text-white">{COMANDO}</pre>
      <button type="button" className={`${bt} mt-2`} onClick={() => void copiar(COMANDO, "Comando copiado.")}>Copiar o comando</button>
      <label className="mt-3 flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Saída do comando
        <textarea value={log} onChange={(e) => setLog(e.target.value)} rows={7} spellCheck={false} className="w-full max-w-3xl rounded border border-slate-300 bg-transparent px-2 py-1 font-mono text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60" />
      </label>
      {m && !m.commits ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">Não reconheci nenhum commit. Use o comando acima sem mudar o formato: cada commit começa com @@.</p> : null}
      {m && m.commits ? (
        <div className="mt-3">
          <p role="status" className="text-sm text-slate-700 dark:text-white/75">Li {m.commits} {m.commits === 1 ? "commit" : "commits"}{m.periodo ? `, de ${m.periodo[0]} a ${m.periodo[1]}` : ""}.</p>
          <pre data-memoria-texto className="mt-2 max-h-96 max-w-3xl overflow-auto whitespace-pre-wrap rounded border border-slate-200 p-3 text-[13px] text-slate-800 dark:border-white/10 dark:text-white/80">{texto}</pre>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={bt} onClick={() => void copiar(texto, "Texto copiado.")}>Copiar o texto</button>
            <button type="button" className={bt} onClick={baixar}>Baixar em Markdown</button>
          </div>
          <p className="mt-2 max-w-2xl text-[13px] text-slate-600 dark:text-white/60">O texto vem só da contagem do histórico: mostra onde se mexe e como os commits são escritos, não por que o código é como é. Nomes de pessoas não entram.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{copiado}</p>
    </details>
  );
}
