"use client";
/** Comparar duas versões de um texto: parágrafos alinhados e, nos reescritos, a diferença palavra a palavra
 *  (lib/docs/compararVersoes). Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { comparacaoEmMarkdown, compararVersoes } from "@/lib/docs/compararVersoes";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const saiu = "bg-rose-100 text-rose-900 line-through dark:bg-rose-500/20 dark:text-rose-200", entrou = "bg-emerald-100 text-emerald-900 no-underline dark:bg-emerald-500/20 dark:text-emerald-200";
const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
export default function CompararVersoes() {
  const [antes, setAntes] = useState(""), [depois, setDepois] = useState(""), [ra, setRa] = useState(""), [rd, setRd] = useState(""), [iguais, setIguais] = useState(false), [recado, setRecado] = useState("");
  const c = useMemo(() => (antes.trim() || depois.trim() ? compararVersoes(antes, depois) : null), [antes, depois]), mudou = c ? c.mudaram + c.novos + c.sairam : 0, dif = c ? c.palavrasDepois - c.palavrasAntes : 0;
  const copiar = async () => { if (!c) return; try { await navigator.clipboard.writeText(comparacaoEmMarkdown(c, ra, rd)); setRecado("Resumo das mudanças copiado."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-comparar-versoes>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Comparar duas versões de um texto</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para ver o que mudou entre dois rascunhos de um artigo, capítulo ou relatório. Cole a versão anterior e a nova: os parágrafos reescritos aparecem com o que saiu riscado e o que entrou marcado.</p>
      <div className="mt-3 grid max-w-4xl gap-3 md:grid-cols-2">
        <div><label className={rot}>Nome da versão anterior (opcional)<input value={ra} onChange={(e) => setRa(e.target.value)} className={campo} /></label><label className={`${rot} mt-2`}>Versão anterior<textarea value={antes} onChange={(e) => setAntes(e.target.value)} rows={6} className={campo} /></label></div>
        <div><label className={rot}>Nome da versão nova (opcional)<input value={rd} onChange={(e) => setRd(e.target.value)} className={campo} /></label><label className={`${rot} mt-2`}>Versão nova<textarea value={depois} onChange={(e) => setDepois(e.target.value)} rows={6} className={campo} /></label></div>
      </div>
      {c ? (
        <div className="mt-3 max-w-4xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{mudou ? `${n(c.mudaram, "parágrafo reescrito", "parágrafos reescritos")}, ${n(c.novos, "novo", "novos")}, ${n(c.sairam, "retirado", "retirados")}, ${n(c.iguais, "igual", "iguais")}.` : "As duas versões têm o mesmo texto."} Palavras: {c.palavrasAntes} antes, {c.palavrasDepois} depois ({dif > 0 ? "+" : ""}{dif}).</p>
          {c.cortado ? <p role="alert" className="mt-1 text-amber-700 dark:text-amber-300">O texto passou do limite de parágrafos; comparei só o começo.</p> : null}
          {mudou ? <>
            <label className="mt-2 flex w-fit items-center gap-2 text-[13px]"><input type="checkbox" checked={iguais} onChange={(e) => setIguais(e.target.checked)} />Mostrar também os parágrafos iguais</label>
            <ol data-blocos className="mt-2 space-y-2">{c.blocos.map((b, i) => b.tipo === "igual" ? (iguais ? <li key={i} data-tipo="igual" className="text-slate-500 dark:text-white/45">{b.texto}</li> : null) : (
              <li key={i} data-tipo={b.tipo}><span className="mr-2 text-[13px] font-semibold">{b.tipo === "novo" ? "Novo" : b.tipo === "saiu" ? "Retirado" : "Reescrito"}</span>
                {b.tipo === "novo" ? <ins className={entrou}>{b.texto}</ins> : b.tipo === "saiu" ? <del className={saiu}>{b.texto}</del> : b.partes.map((p, k) => <span key={k}>{k ? " " : ""}{p.tipo === "=" ? p.t : p.tipo === "+" ? <ins className={entrou}>{p.t}</ins> : <del className={saiu}>{p.t}</del>}</span>)}
              </li>))}</ol>
            <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar o resumo das mudanças</button>
          </> : null}
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Parágrafo é o trecho entre linhas em branco. Um parágrafo que só trocou de lugar aparece como retirado de um ponto e novo em outro. Diferença só de espaços ou quebras de linha não conta.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
