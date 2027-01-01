"use client";
/** Fluxo com etapas e aprovações: a descrição do fluxo é conferida e vira rodadas, com as paradas de cada modo e o
 *  efeito de uma aprovação negada (lib/agent/fluxoComAprovacao). Só desenha o fluxo; não executa. Fechado por padrão. */
import { useMemo, useState } from "react";
import { NOME_MODO, fluxoEmTexto, lerFluxo, paradas, seNegar, type Modo } from "@/lib/agent/fluxoComAprovacao";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function FluxoComAprovacao() {
  const [texto, setTexto] = useState(""), [modo, setModo] = useState<Modo>("aprovacoes"), [negada, setNegada] = useState(""), [recado, setRecado] = useState("");
  const f = useMemo(() => (texto.trim() ? lerFluxo(texto) : null), [texto]), para = useMemo(() => new Set(f ? paradas(f, modo) : []), [f, modo]);
  const comAprovacao = f ? f.etapas.filter((e) => e.aprovar && !f.ciclo.includes(e.nome)) : [], alvo = comAprovacao.some((e) => e.nome === negada) ? negada : "", cai = f && alvo ? seNegar(f, alvo) : [];
  const copiar = async () => { if (!f) return; try { await navigator.clipboard.writeText(fluxoEmTexto(f, modo)); setRecado("Fluxo copiado."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-fluxo-com-aprovacao>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Fluxo com etapas e aprovações</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para desenhar um trabalho em etapas antes de entregá-lo a um agente. Escreva as etapas, de quem cada uma depende e onde alguém precisa aprovar; eu confiro, ponho em ordem e mostro onde a execução para.</p>
      <label className={`${rot} mt-3`}>Etapas, uma por linha, como: treinar &lt;- coletar, limpar [aprovar]
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} spellCheck={false} className={`${campo} w-full max-w-2xl font-mono`} />
      </label>
      <label className={`${rot} mt-2 w-fit`}>Quando parar para uma pessoa
        <select value={modo} onChange={(e) => setModo(e.target.value as Modo)} className={campo}>{(Object.keys(NOME_MODO) as Modo[]).map((m) => <option key={m} value={m}>{NOME_MODO[m]}</option>)}</select>
      </label>
      {f && !f.etapas.length ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">Não reconheci nenhuma etapa. Escreva uma por linha, como: treinar &lt;- coletar</p> : null}
      {f && f.etapas.length ? (
        <div className="mt-3 max-w-2xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{f.etapas.length} {f.etapas.length === 1 ? "etapa" : "etapas"} em {f.rodadas.length} {f.rodadas.length === 1 ? "rodada" : "rodadas"}; {para.size ? `a execução para ${para.size} ${para.size === 1 ? "vez" : "vezes"}.` : "a execução não para."}{f.valido ? "" : " O fluxo tem problemas a resolver."}</p>
          {f.erros.length ? <ul data-erros className="mt-2 list-disc pl-5 text-[13px] text-amber-700 dark:text-amber-300">{f.erros.map((e) => <li key={e}>{e}</li>)}</ul> : null}
          <ol data-rodadas className="mt-2 list-decimal pl-6">{f.rodadas.map((r) => <li key={r.join("|")}>{r.map((n, i) => <span key={n}>{i ? ", " : ""}{n}{para.has(n) ? <span className="font-semibold text-amber-700 dark:text-amber-300"> (para antes)</span> : null}</span>)}</li>)}</ol>
          {comAprovacao.length ? (
            <div className="mt-3" data-se-negar>
              <label className={`${rot} w-fit`}>Se a aprovação for negada antes de
                <select value={alvo} onChange={(e) => setNegada(e.target.value)} className={campo}><option value="">Escolha uma etapa</option>{comAprovacao.map((e) => <option key={e.chave} value={e.nome}>{e.nome}</option>)}</select>
              </label>
              {alvo ? <p className="mt-1" data-cai>{cai.length === 1 ? `Só ${cai[0]} deixa de rodar.` : `Deixam de rodar ${cai.length} etapas: ${cai.join(", ")}.`} O que já foi feito antes continua feito.</p> : null}
            </div>
          ) : null}
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar o fluxo</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">É o desenho do fluxo. Eu não executo as etapas, não guardo histórico e não retomo depois de uma pausa.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
