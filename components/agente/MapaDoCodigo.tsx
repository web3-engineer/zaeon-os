"use client";
/** Mapa do código: a pessoa cola a saída de `git ls-files` e recebe o mapa das pastas, linguagens e testes em Markdown.
 *  Lido no aparelho (lib/agent/mapaDoCodigo); nada é enviado. Fechado por padrão. */
import { useDeferredValue, useMemo, useState } from "react";
import { COMANDO, mapaDoCodigo, mapaEmTexto } from "@/lib/agent/mapaDoCodigo";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";

const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function MapaDoCodigo() {
  const [lista, setLista] = useState(""), d = useDeferredValue(lista), [recado, setRecado] = useState("");
  const m = useMemo(() => (d.trim() ? mapaDoCodigo(d) : null), [d]), texto = useMemo(() => (m ? mapaEmTexto(m) : ""), [m]);
  const copiar = async (o: string, ok: string) => { try { await navigator.clipboard.writeText(o); setRecado(ok); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  const baixar = () => { const u = URL.createObjectURL(new Blob([texto], { type: "text/markdown;charset=utf-8" })), a = document.createElement("a"); a.href = u; a.download = nomeDoArquivo("mapa-do-codigo", "md"); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  return (
    <details data-mapa-do-codigo>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Mapa do código</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Rode <code className="font-mono text-slate-900 dark:text-white">{COMANDO}</code> na pasta do repositório e cole a saída. Sai o mapa das pastas, das linguagens e de onde estão os testes, pronto para a documentação.</p>
      <button type="button" className={`${bt} mt-2`} onClick={() => void copiar(COMANDO, "Comando copiado.")}>Copiar o comando</button>
      <label className="mt-3 flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Lista de arquivos
        <textarea value={lista} onChange={(e) => setLista(e.target.value)} rows={7} spellCheck={false} className="w-full max-w-3xl rounded border border-slate-300 bg-transparent px-2 py-1 font-mono text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60" />
      </label>
      {m && !m.arquivos ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">Não reconheci nenhum caminho de arquivo. Cole a saída do comando, um arquivo por linha.</p> : null}
      {m && m.arquivos ? (
        <div className="mt-3">
          <p role="status" className="text-sm text-slate-700 dark:text-white/75">Li {m.arquivos} {m.arquivos === 1 ? "arquivo" : "arquivos"} em {m.pastas.length} {m.pastas.length === 1 ? "pasta principal" : "pastas principais"}.{m.semTeste.length ? ` ${m.semTeste.length} ${m.semTeste.length === 1 ? "pasta de código não tem" : "pastas de código não têm"} nenhum teste.` : ""}</p>
          <pre data-mapa-texto className="mt-2 max-h-96 max-w-3xl overflow-auto whitespace-pre-wrap rounded border border-slate-200 p-3 text-[13px] text-slate-800 dark:border-white/10 dark:text-white/80">{texto}</pre>
          <div className="mt-2 flex flex-wrap gap-2"><button type="button" className={bt} onClick={() => void copiar(texto, "Mapa copiado.")}>Copiar o mapa</button><button type="button" className={bt} onClick={baixar}>Baixar em Markdown</button></div>
          <p className="mt-2 max-w-2xl text-[13px] text-slate-600 dark:text-white/60">O mapa vem só dos nomes dos arquivos. Ele não lê o código, então não diz o que cada parte faz nem aponta código sem uso.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
