"use client";
/** Contexto como sistema de arquivos: os arquivos escolhidos são lidos só no navegador e percorridos com pwd, cd, ls,
 *  tree, cat, grep e find (lib/agent/contextoComoArquivos). Nada é enviado nem gravado. Fechado por padrão. */
import { useState } from "react";
import { executar, montarContexto, type Contexto } from "@/lib/agent/contextoComoArquivos";

const MAX_ARQ = 1_000_000;
const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function ContextoComoArquivos() {
  const [ctx, setCtx] = useState<Contexto | null>(null), [cwd, setCwd] = useState(""), [linha, setLinha] = useState(""), [saida, setSaida] = useState<{ comando: string; texto: string; erro: boolean } | null>(null), [recado, setRecado] = useState("");
  const escolher = async (lista: FileList | null) => {
    const fs = [...(lista ?? [])]; if (!fs.length) return; let grandes = 0; const entradas: { caminho: string; conteudo: string }[] = [];
    for (const f of fs) { if (f.size > MAX_ARQ) { grandes++; continue; } try { entradas.push({ caminho: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, conteudo: await f.text() }); } catch { grandes++; } }
    const c = montarContexto(entradas), fora = grandes + c.ignorados; setCtx(c); setCwd(""); setSaida(null);
    setRecado(`${c.arquivos.size} ${c.arquivos.size === 1 ? "arquivo lido" : "arquivos lidos"}${fora ? `; ${fora} ${fora === 1 ? "ficou" : "ficaram"} de fora (grande demais, repetido ou além do limite)` : ""}.`);
  };
  const rodar = () => { if (!ctx || !linha.trim()) return; const r = executar(ctx, cwd, linha); setCwd(r.cwd); setSaida({ comando: linha.trim(), texto: r.saida, erro: r.erro }); setLinha(""); };
  return (
    <details data-contexto-como-arquivos>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Navegar pelo contexto como arquivos</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para achar algo num monte de notas, memórias ou habilidades sem abrir tudo. Escolha os arquivos e percorra com os comandos de terminal. Eles são lidos só aqui no navegador; nada é enviado.</p>
      <label className={`${rot} mt-3 w-fit`}>Arquivos de texto (pode escolher vários)
        <input type="file" multiple onChange={(e) => void escolher(e.target.files)} className="text-sm text-slate-700 dark:text-white/75" />
      </label>
      <p aria-live="polite" data-recado className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
      {ctx && ctx.arquivos.size ? (
        <div className="mt-2 max-w-2xl">
          <form onSubmit={(e) => { e.preventDefault(); rodar(); }} className="flex flex-wrap items-end gap-2">
            <label className={`${rot} min-w-0 flex-1`}>Comando, na pasta <code data-cwd>/{cwd}</code>
              <input value={linha} onChange={(e) => setLinha(e.target.value)} maxLength={500} spellCheck={false} autoComplete="off" className={`${campo} font-mono`} />
            </label>
            <button type="submit" className={bt} disabled={!linha.trim()}>Rodar</button>
          </form>
          <p className="mt-1 text-[13px] text-slate-600 dark:text-white/60">Comandos: pwd, cd, ls, tree, cat, grep (com -i para ignorar maiúsculas), find (aceita *) e ajuda.</p>
          {saida ? <div className="mt-2"><p className="font-mono text-[13px] text-slate-600 dark:text-white/60">$ {saida.comando}</p><pre data-saida role={saida.erro ? "alert" : "status"} className={`mt-1 max-h-80 overflow-auto whitespace-pre-wrap rounded border border-slate-200 p-3 text-[13px] dark:border-white/10 ${saida.erro ? "text-amber-700 dark:text-amber-300" : "text-slate-800 dark:text-white/80"}`}>{saida.texto}</pre></div> : null}
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">A busca é por texto exato. Não procuro por significado, e esta tela não abre sozinha a memória e as habilidades da sua conta.</p>
        </div>
      ) : null}
    </details>
  );
}
