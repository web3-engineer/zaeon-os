"use client";
/** Afiar o pedido (lib/chat/afiarPedido): mostra o que o pedido não diz e troca o texto da caixa pelo pedido completo. Fechado por padrão. */
import { useState } from "react";
import { NOME_DO_PONTO, lerPedido, montarPedido, mudou, resumoDaLeitura, type Respostas } from "@/lib/chat/afiarPedido";

const anel = "focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export function AfiarPedido({ pedido, aoTrocar }: { pedido: string; aoTrocar: (novo: string) => void }) {
  const [r, setR] = useState<Respostas>({}), [recado, setRecado] = useState("");
  const l = lerPedido(pedido);
  return (
    <details className="basis-full" data-afiar-pedido>
      <summary className={`w-fit cursor-pointer select-none rounded ${anel}`}>Afiar o pedido</summary>
      <p className="mt-1.5" role="status">{resumoDaLeitura(l)}</p>
      {l.avisos.length ? <ul data-avisos className="mt-1 list-disc pl-5">{l.avisos.map((a) => <li key={a}>{a}</li>)}</ul> : null}
      {l.palavras && l.falta.length ? (
        <>
          <div className="mt-2 grid max-w-xl gap-2">
            {l.falta.map((p) => <label key={p} className="flex flex-col gap-0.5">{NOME_DO_PONTO[p]}<input data-ponto={p} value={r[p] ?? ""} maxLength={200} onChange={(e) => { setR((v) => ({ ...v, [p]: e.target.value })); setRecado(""); }} className={`rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white ${anel}`} /></label>)}
          </div>
          <button type="button" disabled={!mudou(pedido, r)} onClick={() => { aoTrocar(montarPedido(pedido, r)); setR({}); setRecado("Pedido trocado na caixa de mensagem. Nada foi enviado."); }} className={`mt-2 rounded border border-slate-300 px-2 py-0.5 disabled:opacity-50 dark:border-white/15 ${anel}`}>Pôr no pedido</button>
          <p className="mt-1">Responda só o que fizer diferença; o resto pode ficar em branco. A sua frase não é reescrita: as respostas entram como linhas embaixo dela.</p>
        </>
      ) : null}
      <p aria-live="polite" className="mt-1">{recado}</p>
    </details>
  );
}
