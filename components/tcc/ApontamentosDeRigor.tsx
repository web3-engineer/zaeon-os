"use client";
// As frases do próprio trabalho que pedem cuidado (lib/tcc/rigor `apontamentosDoTexto`), logo abaixo da resposta da
// correção. Fechado por padrão, para não encher a conversa; cada item traz a seção, a frase e como reescrever.
import type { ApontamentoDoTexto } from "@/lib/tcc/rigor";

export default function ApontamentosDeRigor({ apontamentos, retratadasFora = 0 }: { apontamentos?: readonly ApontamentoDoTexto[]; retratadasFora?: number }) {
  const n = apontamentos?.length ?? 0;
  if (!n && !retratadasFora) return null;
  return (
    <details data-apontamentos-de-rigor className="mt-2 rounded-xl border border-amber-400/30 bg-amber-400/5 px-3 py-2 text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">
      <summary className="cursor-pointer select-none font-medium text-amber-700 dark:text-amber-300">
        {n ? `${n === 1 ? "Uma frase do seu texto pede" : `${n} frases do seu texto pedem`} cuidado` : "Fontes deixadas de fora"}
      </summary>
      {n > 0 && (
        <ul className="mt-2 space-y-3">
          {apontamentos!.map((a, i) => (
            <li key={`${a.secaoId}:${i}`} data-apontamento={a.tipo}>
              <p className="font-medium">{a.nome} <span className="font-normal text-slate-500 dark:text-slate-400">em {a.secao}</span></p>
              <blockquote className="mt-1 border-l-2 border-amber-400/60 pl-2 italic">“{a.frase}”</blockquote>
              <p className="mt-1 text-slate-600 dark:text-slate-300">{a.conselho}</p>
            </li>
          ))}
        </ul>
      )}
      {retratadasFora > 0 && <p data-retratadas className="mt-2">{retratadasFora === 1 ? "Um artigo retratado que a busca trouxe ficou de fora das fontes." : `${retratadasFora} artigos retratados que a busca trouxe ficaram de fora das fontes.`}</p>}
    </details>
  );
}
