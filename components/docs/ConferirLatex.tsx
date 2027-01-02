"use client";
/** Conferência de LaTeX e BibTeX enquanto se escreve: a lista do que quebraria a compilação, com a linha.
 *  A conferência é feita no aparelho (lib/docs/conferirLatex) e nada é enviado enquanto se digita.
 *  "Gerar o PDF" é o único momento em que o texto sai daqui: vai ao compilador da casa e volta como PDF. Fechada por padrão. */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { conferirLatex } from "@/lib/docs/conferirLatex";
import { pedirPdfDoLatex } from "@/lib/docs/pedirPdfDoLatex";

type Pdf = { estado: "parado" } | { estado: "gerando" } | { estado: "pronto"; url: string; nome: string; kb: number } | { estado: "falhou"; recado: string; motivos: string[] };
const botao = "rounded border border-slate-300 px-3 py-1 text-sm text-slate-800 disabled:opacity-50 dark:border-white/15 dark:text-white/85 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";

const caixa = "w-full rounded border border-slate-300 bg-transparent px-2 py-1 font-mono text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export default function ConferirLatex() {
  const [tex, setTex] = useState(""), [bib, setBib] = useState("");
  const texD = useDeferredValue(tex), bibD = useDeferredValue(bib);
  const r = useMemo(() => (texD.trim() || bibD.trim() ? conferirLatex(texD, bibD) : null), [texD, bibD]);
  const graves = r ? r.achados.filter((a) => a.grave).length : 0, avisos = r ? r.achados.length - graves : 0;
  const [pdf, setPdf] = useState<Pdf>({ estado: "parado" });
  const urlDoPdf = pdf.estado === "pronto" ? pdf.url : null;
  useEffect(() => () => { if (urlDoPdf) URL.revokeObjectURL(urlDoPdf); }, [urlDoPdf]);
  // o PDF vale para o texto que o gerou: mexeu no texto ou na bibliografia, o PDF antigo sai da tela
  const rascunho = useRef({ tex, bib }); rascunho.current = { tex, bib };
  useEffect(() => { setPdf((a) => (a.estado === "parado" ? a : { estado: "parado" })); }, [tex, bib]);
  const gerar = async () => {
    const enviado = { tex, bib };
    setPdf({ estado: "gerando" });
    const p = await pedirPdfDoLatex(enviado);
    if (rascunho.current.tex !== enviado.tex || rascunho.current.bib !== enviado.bib) return;   // resultado de um rascunho que já mudou
    setPdf(p.ok ? { estado: "pronto", url: URL.createObjectURL(p.blob), nome: p.nome, kb: Math.max(1, Math.round(p.blob.size / 1024)) } : { estado: "falhou", recado: p.recado, motivos: p.motivos });
  };
  return (
    <details data-conferir-latex>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Conferência de LaTeX e BibTeX</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole o texto em LaTeX e, se tiver, a bibliografia. A lista mostra o que quebraria a compilação ou sairia com interrogação no PDF, com a linha.</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className={rot}>Texto em LaTeX<textarea value={tex} onChange={(e) => setTex(e.target.value)} rows={10} spellCheck={false} className={caixa} /></label>
        <label className={rot}>Bibliografia em BibTeX (opcional)<textarea value={bib} onChange={(e) => setBib(e.target.value)} rows={10} spellCheck={false} className={caixa} /></label>
      </div>
      <div data-gerar-pdf className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <button type="button" onClick={gerar} disabled={!tex.trim() || pdf.estado === "gerando"} className={botao}>{pdf.estado === "gerando" ? "Gerando o PDF…" : "Gerar o PDF"}</button>
        {pdf.estado === "pronto" ? <a href={pdf.url} download={pdf.nome} className="text-cyan-700 underline dark:text-cyan-300">Baixar {pdf.nome} ({pdf.kb} KB)</a> : null}
        <span className="text-[13px] text-slate-600 dark:text-white/60">O texto vai ao compilador da casa e volta como PDF. A bibliografia colada entra como <span className="font-mono">referencias.bib</span>.</span>
      </div>
      {pdf.estado === "falhou" ? (
        <div role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">
          <p>{pdf.recado}</p>
          {pdf.motivos.length ? <ul data-motivos className="mt-1 list-disc pl-5 text-slate-700 dark:text-white/75">{pdf.motivos.map((m, i) => <li key={i}>{m}</li>)}</ul> : null}
        </div>
      ) : null}
      {pdf.estado === "pronto" ? (
        <details data-ver-pdf className="mt-2 text-sm">
          <summary className="w-fit cursor-pointer select-none rounded text-slate-700 dark:text-white/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Ver o PDF aqui</summary>
          <iframe title="PDF gerado" src={pdf.url} className="mt-2 h-[70vh] w-full rounded border border-slate-300 dark:border-white/15" />
        </details>
      ) : null}
      {r ? (
        <div className="mt-3 text-sm">
          <p role="status" className={graves ? "text-red-700 dark:text-red-300" : avisos ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-300"}>
            {graves ? `${plural(graves, "problema", "problemas")} que ${graves === 1 ? "quebra" : "quebram"} a compilação${avisos ? ` e ${plural(avisos, "aviso", "avisos")}` : ""}.` : avisos ? `Nada quebra a compilação; ${plural(avisos, "aviso", "avisos")}.` : "Não achei nada que quebre a compilação."}
          </p>
          {r.achados.length ? (
            <ul data-achados className="mt-2 flex flex-col gap-1">
              {r.achados.map((a, i) => (
                <li key={i} className="flex gap-2 text-slate-700 dark:text-white/75">
                  <span className="w-36 shrink-0 font-mono text-[12px] text-slate-500 dark:text-white/50">{a.onde === "tex" ? "texto" : "bibliografia"}, linha {a.linha}</span>
                  <span><span className={a.grave ? "font-semibold text-red-700 dark:text-red-300" : "font-semibold text-amber-700 dark:text-amber-300"}>{a.grave ? "Quebra" : "Aviso"}:</span> {a.texto}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Lidos: {plural(r.contagem.ambientes, "ambiente", "ambientes")}, {plural(r.contagem.rotulos, "rótulo", "rótulos")}, {plural(r.contagem.referencias, "referência", "referências")}, {plural(r.contagem.citacoes, "citação", "citações")}{bibD.trim() ? `, ${plural(r.contagem.entradas, "entrada", "entradas")} na bibliografia` : ""}. Esta conferência lê o texto, não compila: comando de pacote que não existe ou erro de digitação num comando só o compilador acusa (use Gerar o PDF).</p>
        </div>
      ) : null}
    </details>
  );
}
