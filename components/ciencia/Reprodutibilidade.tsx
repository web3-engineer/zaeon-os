"use client";
/** Lista de reprodutibilidade: o plano ou a seção de método colada é lida frase a frase e a tela diz de quais dos dez
 *  itens o texto fala e o que falta escrever (lib/scholar/reprodutibilidade). Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { lerPlano, listaEmMarkdown } from "@/lib/scholar/reprodutibilidade";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function Reprodutibilidade() {
  const [texto, setTexto] = useState(""), [recado, setRecado] = useState("");
  const l = useMemo(() => (texto.trim() ? lerPlano(texto) : null), [texto]), falta = l ? l.itens.filter((i) => !i.frase) : [], tem = l ? l.itens.filter((i) => i.frase) : [];
  const copiar = async () => { if (!l) return; try { await navigator.clipboard.writeText(listaEmMarkdown(l)); setRecado("Lista copiada."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-reprodutibilidade>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Outra pessoa consegue repetir o experimento?</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para quem está escrevendo o plano ou a seção de método. Cole o texto: a lista diz de quais dos dez itens que alguém precisa para repetir o experimento o texto fala, e o que falta escrever.</p>
      <label className={`${rot} mt-3`}>Plano ou seção de método
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} className={`${campo} w-full max-w-2xl`} />
      </label>
      {l ? (
        <div className="mt-3 max-w-2xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">O texto fala de {l.atendidos} dos {l.itens.length} itens.{falta.length ? "" : " Nenhum faltando."}</p>
          {falta.length ? <ul data-falta className="mt-2 list-disc space-y-1 pl-5">{falta.map((i) => <li key={i.chave}><span className="font-semibold text-slate-900 dark:text-white">{i.nome}.</span> {i.escrever}</li>)}</ul> : null}
          {tem.length ? <details className="mt-2" data-tem><summary className="w-fit cursor-pointer select-none rounded text-[13px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Onde o texto fala de cada item ({tem.length})</summary><ul className="mt-1 list-disc space-y-1 pl-5 text-[13px]">{tem.map((i) => <li key={i.chave}><span className="font-semibold">{i.nome}:</span> “{i.frase}”</li>)}</ul></details> : null}
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar a lista</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">É busca de palavras, frase a frase. Falar do assunto não quer dizer que está bem feito, e um texto que diz a mesma coisa com outras palavras aparece como faltando.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
