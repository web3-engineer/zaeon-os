"use client";
/** Trazer as referências de um gerenciador (Zotero, Mendeley, EndNote, JabRef): a pessoa exporta a biblioteca em
 *  BibTeX ou RIS e escolhe o arquivo aqui. Fechado por padrão. O arquivo é lido no navegador e não sai dele. */
import { useState } from "react";
import { MAX_ARQUIVO_DE_REFERENCIAS, emCitacoes, lerReferencias, resumoDaImportacao } from "@/lib/scholar/importarReferencias";
import type { SavedCitation } from "@/lib/useSavedCitations";

export default function ImportarReferencias({ jaSalvas, salvar, agora = Date.now }: { jaSalvas: readonly string[]; salvar: (c: SavedCitation) => void; agora?: () => number }) {
  const [recado, setRecado] = useState("");
  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0]; e.target.value = "";
    if (!arquivo) return;
    if (arquivo.size > MAX_ARQUIVO_DE_REFERENCIAS * 2) { setRecado("O arquivo é grande demais. Exporte uma coleção por vez."); return; }
    try {
      const leitura = lerReferencias(await arquivo.text()), tinha = new Set(jaSalvas), novas = emCitacoes(leitura.refs, agora()).filter((c) => !tinha.has(c.id));
      // a lista põe a mais nova em cima: salvar de trás para a frente mantém a ordem do arquivo
      for (const c of [...novas].reverse()) salvar(c);
      setRecado(resumoDaImportacao(leitura, novas.length));
    } catch { setRecado("Não consegui ler o arquivo."); }
  }
  return (
    <details data-importar-referencias className="rounded-2xl border border-slate-300 px-4 py-3 dark:border-white/10">
      <summary className="w-fit cursor-pointer select-none rounded text-xs font-semibold text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 dark:text-white/80">Trazer do Zotero, Mendeley ou EndNote</summary>
      <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-white/60">Exporte a biblioteca em BibTeX (.bib) ou RIS (.ris) e escolha o arquivo. As referências entram aqui já em ABNT, com o que o arquivo traz: nada é consultado nem completado.</p>
      <label className="mt-2 inline-block cursor-pointer rounded-full border border-cyan-500/40 px-4 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-500/10 focus-within:ring-2 focus-within:ring-cyan-400/60 dark:text-cyan-300">
        Escolher o arquivo
        <input type="file" accept=".bib,.ris,.txt,text/plain,application/x-bibtex,application/x-research-info-systems" className="sr-only" onChange={escolher} />
      </label>
      {recado && <p role="status" className="mt-2 text-xs text-slate-700 dark:text-white/75">{recado}</p>}
    </details>
  );
}
