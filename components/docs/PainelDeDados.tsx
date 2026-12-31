"use client";
/** PAINEL DE DADOS de uma planilha CSV/TSV: os números de cima e os gráficos por categoria (lib/docs/painel). O arquivo é lido aqui, no aparelho. */
import { useMemo, useState } from "react";
import GraficoDados from "@/components/chat/GraficoDados";
import { blocoDoGrafico, origemDoPainel, painelDaTabela } from "@/lib/docs/painel";
import { lerCsv } from "@/lib/docs/tabela";

export default function PainelDeDados({ nome, csv }: { nome: string; csv: string }) {
  const t = useMemo(() => lerCsv(csv, /\.tsv$/i.test(nome) ? "\t" : undefined), [csv, nome]);
  const p = useMemo(() => painelDaTabela(t), [t]);
  const o = useMemo(() => origemDoPainel(t, nome, csv), [t, nome, csv]);
  if (!t.linhas.length) return <p role="alert" className="text-sm text-slate-600 dark:text-white/60">Não achei linhas neste arquivo.</p>;
  return (
    <section aria-label={`Painel de ${nome}`} className="w-full">
      <h2 className="text-xl font-bold text-slate-900 dark:text-white">{nome}</h2>
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
        {p.cartoes.map((c) => (
          <div key={c.nome} className="flex flex-col-reverse">
            <dt className="text-[13px] text-slate-600 dark:text-white/60">{c.nome}</dt>
            <dd className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{c.valor}</dd>
          </div>
        ))}
      </dl>
      {p.graficos.length ? <div className="mt-4 grid gap-x-5 md:grid-cols-2">{p.graficos.map((g) => <GraficoDados key={g.titulo} json={blocoDoGrafico(g, nome)} propria />)}</div>
        : <p className="mt-4 text-sm text-slate-600 dark:text-white/60">Nenhuma coluna desta planilha tem categorias que rendam um gráfico.</p>}
      {p.avisos.map((a) => <p key={a} className="mt-2 text-[13px] text-slate-600 dark:text-white/60">{a}</p>)}
      <details className="mt-4 text-[13px] text-slate-700 dark:text-white/70">
        <summary className="cursor-pointer rounded font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">De onde vêm estes números</summary>
        <p className="mt-2">Arquivo {o.arquivo}, {o.linhas} {o.linhas === 1 ? "linha" : "linhas"}, lido neste aparelho. Impressão digital do conteúdo: <code>{o.impressao}</code> (muda se o arquivo mudar).</p>
        <table className="mt-2 w-full border-collapse text-left">
          <thead><tr><th scope="col" className="py-1 pr-3 font-semibold">Coluna</th><th scope="col" className="py-1 pr-3 font-semibold">Lida como</th><th scope="col" className="py-1 font-semibold">Uso no painel</th></tr></thead>
          <tbody>{o.colunas.map((c) => <tr key={c.coluna} className="border-t border-slate-200 dark:border-white/10"><th scope="row" className="py-1 pr-3 font-normal">{c.coluna}</th><td className="py-1 pr-3">{c.lidaComo}</td><td className="py-1">{c.uso}</td></tr>)}</tbody>
        </table>
        {o.receitas.length ? <ul className="mt-2 list-disc pl-5">{o.receitas.map((r) => <li key={r.grafico}><span className="font-semibold">{r.grafico}:</span> {r.como}</li>)}</ul> : null}
      </details>
    </section>
  );
}

/** escolher um CSV do aparelho e ver o painel; nada é enviado */
export function PainelDeArquivo() {
  const [arq, setArq] = useState<{ nome: string; csv: string } | null>(null);
  return (
    <div>
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 focus-within:ring-2 focus-within:ring-cyan-400/60 dark:border-white/15 dark:text-white">
        Escolher uma planilha (CSV)
        <input type="file" accept=".csv,.tsv,text/csv" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setArq({ nome: f.name, csv: await f.text() }); }} />
      </label>
      {arq ? <div className="mt-6"><PainelDeDados nome={arq.nome} csv={arq.csv} /></div> : null}
    </div>
  );
}
