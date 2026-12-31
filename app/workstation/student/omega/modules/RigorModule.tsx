"use client";
/**
 * RIGOR — o quanto dá para confiar neste resultado, calculado do que a pesquisa já tem (lib/scholar/rigor): quantas
 * fontes são de fato independentes, o que foi retratado, os sinais de cada veículo e a matriz de cobertura
 * (cada afirmação × as fontes que a sustentam). Nada aqui chama modelo nem rede.
 */
import { useMemo } from "react";
import { NOME_SINAL, rigorDaPesquisa } from "@/lib/scholar/rigor";
import type { EvidenceRecord, Paper } from "@/lib/scholar/types";

const curto = (p?: Paper) => (p ? `${p.authors[0]?.split(",")[0]?.split(" ").pop() ?? "Sem autor"}${p.authors.length > 1 ? " et al." : ""}${p.year ? `, ${p.year}` : ""}` : "fonte");
const CARTAO = "rounded-2xl border border-black/[0.06] dark:border-white/10 bg-white/60 dark:bg-white/[0.04] p-4";
const ROTULO = "text-xs text-slate-500 dark:text-white/50";

export default function RigorModule({ references, evidence }: { references: Paper[]; evidence: EvidenceRecord[] }) {
  const r = useMemo(() => rigorDaPesquisa(references, evidence), [references, evidence]);
  const por = useMemo(() => new Map(references.map((p) => [p.id, p])), [references]);
  if (!references.length) return <p className="text-sm text-slate-500 dark:text-white/50">Esta pesquisa ainda não tem fontes para avaliar.</p>;
  const comSinal = Object.entries(r.sinais);
  return (
    <div className="space-y-4 text-sm text-slate-700 dark:text-white/80">
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ["Fontes independentes", `${r.independentes} de ${r.fontes}`],
          ["Afirmações conferidas no texto", `${r.resumo.conferidas} de ${r.resumo.afirmacoes}`],
          ["Apoiadas numa origem só", String(r.resumo.deUmaFonteSo)],
          ["Fontes retratadas", String(r.retratadas.length)],
        ].map(([nome, valor]) => (
          <div key={nome} className={CARTAO}>
            <dt className={ROTULO}>{nome}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-white">{valor}</dd>
          </div>
        ))}
      </dl>

      {r.resumo.semApoio ? (
        <p role="alert" className="rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-rose-700 dark:text-rose-200">
          {r.resumo.semApoio === 1 ? "Uma afirmação ficou" : `${r.resumo.semApoio} afirmações ficaram`} sem apoio: a única fonte foi retratada. Estão no topo da lista abaixo.
        </p>
      ) : null}

      <section aria-label="Matriz de cobertura" className={CARTAO}>
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">O que cada afirmação tem por trás</h3>
        {r.cobertura.length ? (
          <ul className="mt-3 divide-y divide-black/[0.06] dark:divide-white/10">
            {r.cobertura.map((c) => (
              <li key={c.afirmacao} className="py-3 first:pt-0 last:pb-0">
                <p className="leading-relaxed">{c.afirmacao}</p>
                <p className={`mt-1 ${ROTULO}`}>
                  {c.semApoio ? "Sem apoio: a fonte foi retratada."
                    : `${c.independentes} ${c.independentes === 1 ? "origem independente" : "origens independentes"}${c.fontes.length > c.independentes ? ` em ${c.fontes.length} fontes` : ""}: ${c.fontes.map((f) => curto(por.get(f))).join("; ")}. ${c.conferida ? "Trecho conferido no texto." : "Trecho não conferido no texto."}`}
                </p>
              </li>
            ))}
          </ul>
        ) : <p className={`mt-2 ${ROTULO}`}>A pesquisa não registrou afirmações com fonte.</p>}
      </section>

      {r.grupos.length ? (
        <section aria-label="Fontes que contam como uma" className={CARTAO}>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Fontes que contam como uma</h3>
          <ul className="mt-2 space-y-2">
            {r.grupos.map((g) => (
              <li key={g.ids.join()} className="leading-relaxed">
                {g.ids.map((id) => curto(por.get(id))).join(" · ")}
                <span className={`block ${ROTULO}`}>{g.motivo === "mesmo_trabalho" ? "É o mesmo trabalho em mais de uma versão." : "São do mesmo grupo de autores."}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {comSinal.length ? (
        <section aria-label="Sinais das fontes" className={CARTAO}>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Sinais das fontes</h3>
          <ul className="mt-2 space-y-2">
            {comSinal.map(([id, sinais]) => (
              <li key={id} className="leading-relaxed">{por.get(id)?.title}<span className={`block ${ROTULO}`}>{sinais.map((s) => NOME_SINAL[s]).join(". ")}.</span></li>
            ))}
          </ul>
          <p className={`mt-3 ${ROTULO}`}>Isto não é uma nota do periódico: a Zaeon ainda não consulta lista de revistas predatórias nem fator de impacto.</p>
        </section>
      ) : null}

      {r.semUso.length ? <p className={ROTULO}>{r.semUso.length} {r.semUso.length === 1 ? "fonte entrou na lista mas não sustenta" : "fontes entraram na lista mas não sustentam"} nenhuma afirmação da resposta.</p> : null}
    </div>
  );
}
