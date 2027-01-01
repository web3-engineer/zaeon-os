"use client";
/** Preparar um diff para revisão de contexto novo (lib/codigo/diffParaRevisao). Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { lerDiff, pedidoDeRevisao, resumoDoDiff, sinaisDoDiff } from "@/lib/codigo/diffParaRevisao";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
export default function DiffParaRevisao() {
  const [diff, setDiff] = useState(""), [objetivo, setObjetivo] = useState(""), [recado, setRecado] = useState("");
  const arqs = useMemo(() => (diff.trim() ? lerDiff(diff) : []), [diff]), sinais = useMemo(() => sinaisDoDiff(arqs), [arqs]);
  const copiar = async () => { try { await navigator.clipboard.writeText(pedidoDeRevisao(diff, objetivo)); setRecado("Pedido copiado: cole numa conversa nova, sem o histórico desta."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-diff-para-revisao>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Preparar um diff para revisão</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole a saída de git diff. Sai o mapa do que mudou, os sinais que um revisor olha primeiro e um pedido pronto para quem não viu a conversa.</p>
      <div className="mt-3 grid max-w-4xl gap-3">
        <label className={rot}>O que a mudança quer fazer<input value={objetivo} onChange={(e) => setObjetivo(e.target.value)} className={campo} /></label>
        <label className={rot}>Diff<textarea value={diff} onChange={(e) => setDiff(e.target.value)} rows={8} spellCheck={false} className={`${campo} font-mono text-[13px]`} /></label>
      </div>
      {diff.trim() ? (
        <div className="mt-3 max-w-4xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{resumoDoDiff(arqs, sinais)}</p>
          {sinais.length ? (
            <ul data-sinais className="mt-2 space-y-2">
              {sinais.map((s) => <li key={s.id} data-grave={s.grave}><span className={`font-semibold ${s.grave ? "text-rose-700 dark:text-rose-300" : "text-amber-700 dark:text-amber-300"}`}>{s.texto}</span>{s.onde.length ? <span className="font-mono text-[12px]"> {s.onde.join(", ")}</span> : null}</li>)}
            </ul>
          ) : null}
          {arqs.length ? (
            <>
              <ul data-arquivos className="mt-3 space-y-1 font-mono text-[12px]">{arqs.slice(0, 80).map((a) => <li key={a.caminho}>{a.caminho} <span className="text-slate-600 dark:text-white/60">{a.binario ? "binário" : `+${a.mais} −${a.menos}`}, {a.estado}{a.teste ? ", teste" : ""}</span></li>)}</ul>
              {arqs.length > 80 ? <p className="mt-1 text-[13px]">Mostrando 80 de {arqs.length} arquivos; o pedido leva todos.</p> : null}
              <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar o pedido de revisão</button>
              <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Aqui nada é revisado: os sinais vêm de padrões nas linhas novas e o resto fica com o revisor. O diff não sai do seu navegador; quem cola o pedido em outro lugar é você.</p>
            </>
          ) : null}
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
