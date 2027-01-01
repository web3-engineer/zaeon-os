"use client";
/** Conferir os números de um texto contra a fonte (lib/scholar/conferirNumeros). Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { conferenciaEmTexto, conferirNumeros, resumoDaConferencia } from "@/lib/scholar/conferirNumeros";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function ConferirNumeros() {
  const [texto, setTexto] = useState(""), [fonte, setFonte] = useState(""), [recado, setRecado] = useState("");
  const c = useMemo(() => (texto.trim() && fonte.trim() ? conferirNumeros(texto, fonte) : null), [texto, fonte]);
  const nao = c ? c.achados.filter((a) => a.estado === "nao_consta") : [], arr = c ? c.achados.filter((a) => a.estado === "arredondado") : [], sim = c ? c.achados.filter((a) => a.estado === "consta") : [];
  const copiar = async () => { if (!c) return; try { await navigator.clipboard.writeText(conferenciaEmTexto(c)); setRecado("Conferência copiada."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-conferir-numeros>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Os números do texto estão na fonte?</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para conferir um resumo, uma resposta ou um trecho de relatório contra o artigo de onde ele saiu. Cole o texto e a fonte: cada número do texto é procurado na fonte.</p>
      <div className="mt-3 grid max-w-4xl gap-3 md:grid-cols-2">
        <label className={rot}>Texto a conferir<textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} className={campo} /></label>
        <label className={rot}>Texto da fonte<textarea value={fonte} onChange={(e) => setFonte(e.target.value)} rows={6} className={campo} /></label>
      </div>
      {c ? (
        <div className="mt-3 max-w-4xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{c.achados.length ? resumoDaConferencia(c) : "Não achei números para conferir no texto."}</p>
          {!c.numerosNaFonte && c.achados.length ? <p role="alert" className="mt-1 text-amber-700 dark:text-amber-300">A fonte colada não tem nenhum número; confira se é o trecho certo.</p> : null}
          {nao.length ? <div data-nao-constam className="mt-2"><p className="text-[13px] font-semibold">Não constam na fonte</p><ul className="mt-1 list-disc space-y-1 pl-5">{nao.map((a, i) => <li key={i}><span className="font-semibold text-rose-700 dark:text-rose-300">{a.escrito}</span>: “{a.frase}”</li>)}</ul></div> : null}
          {arr.length ? <div data-arredondados className="mt-2"><p className="text-[13px] font-semibold">Arredondados</p><ul className="mt-1 list-disc space-y-1 pl-5">{arr.map((a, i) => <li key={i}><span className="font-semibold text-amber-700 dark:text-amber-300">{a.escrito}</span> (na fonte: {a.naFonte}): “{a.frase}”</li>)}</ul></div> : null}
          {sim.length ? <details className="mt-2" data-constam><summary className="w-fit cursor-pointer select-none rounded text-[13px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Constam na fonte ({sim.length})</summary><p className="mt-1 text-[13px]">{sim.map((a) => a.escrito).join(", ")}</p></details> : null}
          {c.achados.length ? <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar a conferência</button> : null}
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Confere o valor, não o sentido: o número pode constar na fonte falando de outra coisa. Número por extenso e inteiros de um algarismo ficam de fora, e “1,25 milhão” não é convertido para 1.250.000. Um número que o texto calculou a partir da fonte (uma soma, uma diferença) aparece como não consta.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
