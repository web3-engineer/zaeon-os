"use client";
/** Carta de resposta aos revisores: o parecer colado vira a estrutura da carta, ponto a ponto (lib/docs/cartaAosRevisores),
 *  e uma carta em andamento é conferida para achar o que ainda não foi respondido. Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { cartaEmMarkdown, faltaResponder, lerParecer } from "@/lib/docs/cartaAosRevisores";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function CartaAosRevisores() {
  const [parecer, setParecer] = useState(""), [titulo, setTitulo] = useState(""), [carta, setCarta] = useState(""), [recado, setRecado] = useState("");
  const p = useMemo(() => (parecer.trim() ? lerParecer(parecer) : null), [parecer]), f = useMemo(() => (carta.trim() ? faltaResponder(carta) : null), [carta]);
  const copiar = async () => { if (!p?.total) return; try { await navigator.clipboard.writeText(cartaEmMarkdown(p, titulo)); setRecado("Carta copiada."); } catch { setRecado("Não consegui copiar; use o botão de baixar."); } };
  const baixar = () => { if (!p?.total) return; const url = URL.createObjectURL(new Blob([cartaEmMarkdown(p, titulo)], { type: "text/markdown;charset=utf-8" })), a = document.createElement("a"); a.href = url; a.download = "resposta-aos-revisores.md"; a.click(); URL.revokeObjectURL(url); setRecado("Carta baixada."); };
  return (
    <details data-carta-aos-revisores>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Carta de resposta aos revisores</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para quem recebeu o parecer de um artigo e precisa responder ponto a ponto. Cole o parecer: cada comentário vira um ponto numerado da carta, com a citação e o espaço da resposta e da mudança no manuscrito.</p>
      <label className={`${rot} mt-3`}>Parecer dos revisores
        <textarea value={parecer} onChange={(e) => setParecer(e.target.value)} rows={5} className={`${campo} w-full max-w-2xl`} />
      </label>
      <label className={`${rot} mt-2`}>Título do manuscrito (opcional)
        <input value={titulo} onChange={(e) => setTitulo(e.target.value)} className={`${campo} w-full max-w-2xl`} />
      </label>
      {p ? (p.total ? (
        <div className="mt-3 max-w-2xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{p.total === 1 ? "1 ponto" : `${p.total} pontos`} de {p.revisores.length === 1 ? "1 revisor" : `${p.revisores.length} revisores`}: {p.maiores} {p.maiores === 1 ? "maior" : "maiores"} e {p.total - p.maiores} {p.total - p.maiores === 1 ? "menor" : "menores"}.</p>
          <ul data-pontos className="mt-2 space-y-1">{p.revisores.flatMap((r) => r.pontos.map((pt) => <li key={pt.id}><span className="font-semibold">{pt.id}</span> ({r.nome}, {pt.peso}): {pt.texto.length > 160 ? pt.texto.slice(0, 160) + "…" : pt.texto}</li>))}</ul>
          <div className="mt-3 flex flex-wrap gap-2"><button type="button" className={bt} onClick={() => void copiar()}>Copiar a carta</button><button type="button" className={bt} onClick={baixar}>Baixar a carta (.md)</button></div>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">O peso sai do título da seção do parecer (maiores, menores) ou, sem título, das palavras do comentário; confira. A carta sai com as respostas em branco: quem responde é você.</p>
        </div>
      ) : <p role="status" className="mt-3 text-sm text-slate-700 dark:text-white/75">Não achei nenhum comentário no texto.</p>) : null}
      <details className="mt-3" data-conferir-carta>
        <summary className="w-fit cursor-pointer select-none rounded text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Conferir uma carta em andamento</summary>
        <label className={`${rot} mt-2`}>Carta, no formato gerado acima
          <textarea value={carta} onChange={(e) => setCarta(e.target.value)} rows={5} className={`${campo} w-full max-w-2xl`} />
        </label>
        {f ? <p data-falta role="status" className="mt-2 max-w-2xl text-sm text-slate-700 dark:text-white/75">{!f.pontos ? "Não achei pontos nessa carta (procuro os títulos “Ponto 1.1”)." : !f.faltam.length ? `Os ${f.pontos} pontos têm resposta e mudança preenchidas.` : `Em branco em ${f.faltam.length} de ${f.pontos}: ${f.faltam.map((x) => `${x.id} (${x.resposta && x.mudanca ? "resposta e mudança" : x.resposta ? "resposta" : "mudança"})`).join(", ")}.`}</p> : null}
      </details>
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
