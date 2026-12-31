"use client";
/** Medição da busca na memória: casos de prova (pergunta; o que devia voltar; o que voltou) viram acerto, cobertura,
 *  precisão, posição e ordem, com a lista dos casos que falharam (lib/agent/medirMemoria). Conta feita no aparelho.
 *  Fechado por padrão. */
import { useMemo, useState } from "react";
import { K_MAX, K_PADRAO, medicaoEmMarkdown, medirMemoria, pct, piores } from "@/lib/agent/medirMemoria";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function MedirMemoria() {
  const [texto, setTexto] = useState(""), [k, setK] = useState(String(K_PADRAO)), [recado, setRecado] = useState("");
  const m = useMemo(() => (texto.trim() ? medirMemoria(texto, Number(k)) : null), [texto, k]), ruins = m ? piores(m) : [];
  const copiar = async () => { if (!m) return; try { await navigator.clipboard.writeText(medicaoEmMarkdown(m)); setRecado("Medição copiada."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  const medidas: [string, string, string][] = m ? [["Acerto", pct(m.acerto), "casos em que ao menos um esperado voltou"], ["Cobertura", pct(m.cobertura), "quanto do esperado voltou, em média"], ["Precisão", pct(m.precisao), "quanto do que voltou era esperado"], ["Posição", m.mrr.toFixed(3).replace(".", ","), "1 dividido pela posição do primeiro esperado, em média"], ["Ordem", m.ndcg.toFixed(3).replace(".", ","), "premia esperado no topo da lista"]] : [];
  return (
    <details data-medir-memoria>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Medição da busca na memória</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para saber se a memória devolve o que devia. Traga perguntas de prova com o que devia voltar e o que voltou; eu faço as contas e mostro onde falhou.</p>
      <label className={`${rot} mt-3`}>Casos, um por linha: pergunta; o que devia voltar; o que voltou, na ordem
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} spellCheck={false} className={`${campo} w-full max-w-2xl font-mono`} />
      </label>
      <label className={`${rot} mt-2 w-fit`}>Quantos primeiros resultados olhar
        <input type="number" min={1} max={K_MAX} value={k} onChange={(e) => setK(e.target.value)} className={`${campo} w-24`} />
      </label>
      {m && !m.casos.length ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">Não reconheci nenhum caso. Escreva como: quem orienta o projeto?; m12, m40; m40, m7, m12</p> : null}
      {m && m.casos.length ? (
        <div className="mt-3 max-w-2xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{m.casos.length} {m.casos.length === 1 ? "caso medido" : "casos medidos"}, olhando os {m.k} primeiros resultados.</p>
          <dl data-medidas className="mt-2 grid grid-cols-[auto_auto_1fr] gap-x-4 gap-y-1">{medidas.map(([nome, valor, oQue]) => <div key={nome} className="contents"><dt className="font-semibold text-slate-900 dark:text-white">{nome}</dt><dd className="font-mono" data-medida={nome}>{valor}</dd><dd className="text-[13px] text-slate-600 dark:text-white/60">{oQue}</dd></div>)}</dl>
          {m.semNada || m.ignoradas.length || m.cortado ? <ul data-avisos className="mt-2 list-disc pl-5 text-[13px] text-amber-700 dark:text-amber-300">{m.semNada ? <li>{m.semNada} {m.semNada === 1 ? "caso não trouxe" : "casos não trouxeram"} resultado nenhum.</li> : null}{m.ignoradas.map((g) => <li key={g.linha}>Linha {g.linha} ficou de fora: {g.motivo}.</li>)}{m.cortado ? <li>A lista é grande demais; medi só o começo.</li> : null}</ul> : null}
          {ruins.length ? <section className="mt-3" data-piores><h3 className="font-semibold text-slate-900 dark:text-white">Casos que não trouxeram tudo</h3><ul className="mt-1 max-h-72 list-disc overflow-auto pl-5">{ruins.map((c) => <li key={c.linha}>{c.pergunta}: faltou <span className="font-mono text-[13px]">{c.faltaram.join(", ")}</span>{c.posicao ? `; o primeiro esperado veio na posição ${c.posicao}` : "; nenhum esperado voltou"}.</li>)}</ul></section> : <p className="mt-2">Todos os casos trouxeram tudo o que era esperado.</p>}
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar a medição</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Eu comparo os identificadores que você colou; não consulto a memória. Um trecho certo com outro identificador conta como erro.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
