"use client";
/** Análise de resultados de experimento: cola a tabela, vê os grupos, o gráfico e as comparações, e baixa o relatório.
 *  As contas são feitas aqui no aparelho (lib/docs/analiseDeResultados); nada é enviado. */
import { useMemo, useState } from "react";
import { analisarResultados, fraseDoPar, graficoDosGrupos, relatorioEmMarkdown } from "@/lib/docs/analiseDeResultados";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";

const EXEMPLO = "controle;tratamento\n10,1;14,2\n11,3;15,0\n9,8;13,4\n10,4;16,1\n12,0;15,3\n10,6;14,7";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 disabled:opacity-50 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const baixar = (nome: string, texto: string, tipo: string) => { const u = URL.createObjectURL(new Blob([texto], { type: tipo })); const a = document.createElement("a"); a.href = u; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
const num = (v: number) => (Number.isFinite(v) ? Number(v.toPrecision(4)).toLocaleString("pt-BR", { maximumFractionDigits: 6 }) : "sem valor");

export default function AnaliseDeResultados() {
  const [texto, setTexto] = useState("");
  const a = useMemo(() => (texto.trim() ? analisarResultados(texto) : null), [texto]);
  const boa = a && !("erro" in a) ? a : null, svg = useMemo(() => (boa ? graficoDosGrupos(boa.grupos) : ""), [boa]);
  return (
    <section aria-labelledby="resultados" data-analise-de-resultados>
      <h2 id="resultados" className="text-xl font-bold text-slate-900 dark:text-white">Análise de resultados de experimento</h2>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole a tabela das medidas. Cada coluna de números é um grupo; ou então uma coluna diz o grupo e outra traz a medida. A primeira linha é o cabeçalho.</p>
      <label className="mt-3 flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Tabela (copiada da planilha ou em CSV)
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} spellCheck={false} className="w-full max-w-3xl rounded border border-slate-300 bg-transparent px-2 py-1 font-mono text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60" />
      </label>
      {!texto.trim() ? <button type="button" className={`${bt} mt-2`} onClick={() => setTexto(EXEMPLO)}>Usar uma tabela de exemplo</button> : null}
      {a && "erro" in a ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">{a.erro}</p> : null}
      {boa ? (
        <div className="mt-4">
          <div className="overflow-x-auto">
            <table className="text-left text-[13px] text-slate-700 dark:text-white/75">
              <caption className="sr-only">Descrição de cada grupo</caption>
              <thead><tr className="text-slate-500 dark:text-white/50">{["Grupo", "n", "Média", "Desvio padrão", "Mediana", "Intervalo de 95% da média"].map((c) => <th key={c} scope="col" className="py-1 pr-5 font-medium">{c}</th>)}</tr></thead>
              <tbody>{boa.grupos.map((g) => (<tr key={g.nome} className="border-t border-slate-200 dark:border-white/10"><th scope="row" className="py-1 pr-5 font-semibold text-slate-900 dark:text-white">{g.nome}</th><td className="pr-5 font-mono">{g.d.n}</td><td className="pr-5 font-mono">{num(g.d.media)}</td><td className="pr-5 font-mono">{g.d.n > 1 ? num(g.d.desvio) : "sem valor"}</td><td className="pr-5 font-mono">{num(g.d.mediana)}</td><td className="pr-5 font-mono">{g.d.ic95 ? `${num(g.d.ic95[0])} a ${num(g.d.ic95[1])}` : "sem valor"}</td></tr>))}</tbody>
            </table>
          </div>
          {svg ? <img alt={`Gráfico: média de ${boa.grupos.map((g) => g.nome).join(", ")} com o intervalo de 95% e os pontos medidos`} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} className="mt-4 w-full max-w-3xl rounded-lg bg-white" /> : null}
          {boa.pares.length ? (<><h3 className="mt-4 text-sm font-bold text-slate-900 dark:text-white">Comparações entre os grupos</h3><ul data-comparacoes className="mt-1 list-disc pl-5 text-sm text-slate-700 dark:text-white/75">{boa.pares.map((p) => <li key={`${p.a}|${p.b}`}>{fraseDoPar(p)}</li>)}</ul></>) : null}
          <details className="mt-3 text-[13px] text-slate-600 dark:text-white/60">
            <summary className="w-fit cursor-pointer select-none rounded font-semibold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">O que ter em conta ({boa.avisos.length})</summary>
            <ul className="mt-1 list-disc pl-5">{boa.avisos.map((v) => <li key={v}>{v}</li>)}</ul>
          </details>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={bt} onClick={() => baixar(nomeDoArquivo("analise-dos-resultados", "md"), relatorioEmMarkdown(boa), "text/markdown;charset=utf-8")}>Baixar o relatório</button>
            {svg ? <button type="button" className={bt} onClick={() => baixar(nomeDoArquivo("grafico-dos-grupos", "svg"), svg, "image/svg+xml")}>Baixar o gráfico</button> : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
