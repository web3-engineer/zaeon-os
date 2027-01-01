"use client";
/** Próximo passo do experimento: a pessoa lista o resultado de cada tentativa e recebe seguir, refinar, mudar de rumo ou
 *  ramificar, com a regra que levou à decisão (lib/scholar/proximoPasso). Conta feita no aparelho. Fechado por padrão. */
import { useMemo, useState } from "react";
import { NOME_DECISAO, lerTentativas, passoEmTexto, proximoPasso } from "@/lib/scholar/proximoPasso";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function ProximoPasso() {
  const [texto, setTexto] = useState(""), [maior, setMaior] = useState(true), [alvo, setAlvo] = useState(""), [recado, setRecado] = useState("");
  const lido = useMemo(() => lerTentativas(texto), [texto]), meta = alvo.trim() ? Number(alvo.trim().replace(",", ".")) : null;
  const p = useMemo(() => proximoPasso(lido.tentativas, { maiorMelhor: maior, alvo: meta !== null && Number.isFinite(meta) ? meta : null }), [lido, maior, meta]);
  const copiar = async () => { if (!p) return; try { await navigator.clipboard.writeText(passoEmTexto(p)); setRecado("Decisão copiada."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-proximo-passo>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Próximo passo do experimento</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Liste o resultado de cada tentativa, na ordem em que foram feitas; a primeira é a linha de base. Eu digo se vale seguir, refinar, mudar de rumo ou comparar duas, e por qual regra.</p>
      <label className={`${rot} mt-3`}>Tentativas, uma por linha: nome; valor; desvio (o desvio é opcional)
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} spellCheck={false} className={`${campo} w-full max-w-2xl font-mono`} />
      </label>
      <div className="mt-2 flex flex-wrap items-end gap-4">
        <label className={rot}>O que é melhor<select value={maior ? "maior" : "menor"} onChange={(e) => setMaior(e.target.value === "maior")} className={campo}><option value="maior">Valor maior</option><option value="menor">Valor menor</option></select></label>
        <label className={rot}>Meta (opcional)<input value={alvo} onChange={(e) => setAlvo(e.target.value)} inputMode="decimal" maxLength={20} className={`${campo} w-32`} /></label>
      </div>
      {texto.trim() && !p ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">{lido.tentativas.length === 1 ? "Só reconheci uma tentativa. Preciso da base e de pelo menos mais uma." : "Não reconheci as tentativas. Escreva uma por linha, como: base; 0,71; 0,01"}</p> : null}
      {alvo.trim() && (meta === null || !Number.isFinite(meta)) ? <p role="alert" className="mt-2 text-sm text-amber-700 dark:text-amber-300">A meta precisa ser um número.</p> : null}
      {p ? (
        <div className="mt-3 max-w-2xl text-sm text-slate-700 dark:text-white/75" data-decisao={p.decisao}>
          <p role="status" className="text-lg font-bold text-slate-900 dark:text-white">{NOME_DECISAO[p.decisao]}</p>
          <p className="mt-1">{p.motivo}</p><p className="mt-1 font-semibold text-slate-900 dark:text-white">{p.fazer}</p>
          {p.avisos.length || lido.ignoradas.length ? <ul className="mt-2 list-disc pl-5 text-[13px] text-amber-700 dark:text-amber-300">{p.avisos.map((a) => <li key={a}>{a}</li>)}{lido.ignoradas.length ? <li>Não entendi {lido.ignoradas.length === 1 ? `a linha ${lido.ignoradas[0]}` : `as linhas ${lido.ignoradas.join(", ")}`}; ficaram de fora.</li> : null}</ul> : null}
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar a decisão</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">São regras simples sobre os números que você digitou. Elas não substituem um teste estatístico e não sabem quanto custa cada tentativa.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
