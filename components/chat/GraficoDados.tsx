"use client";

/**
 * GraficoDados — o ```grafico de DADOS (barras) no chat.
 *
 * #756: as barras são TEXTO da página, não uma imagem SVG de largura fixa. A imagem encolhia inteira no celular (a letra
 * ficava com uns 4 px) e só a maior barra tinha número. Agora:
 *  - no celular o nome vai em cima e a barra usa a largura toda; do `sm` pra cima o nome fica do lado, como antes;
 *  - TODA barra tem o número, com a unidade ("84,8 mi"), e número grande tem ponto de milhar ("84.847.187");
 *  - a letra é em `em`, então acompanha o A−/A+ do chat;
 *  - barra de valor pequeno nunca some (largura mínima), e zero não desenha barra (só o "0").
 * Mesma cor do G3 (COR_SERIE), mesma ponta arredondada, mesmo quadro, título e "Fonte: … · números citados pela Aura".
 * Os gráficos automáticos da resposta (G3, svgDoGrafico) continuam SVG — este componente é só o que a pessoa PEDE.
 */
import { useMemo } from "react";
import { COR_SERIE } from "@/lib/agent/grafico";
import { numeroBR, parseGraficoDados } from "@/lib/chat/graficoDados";
import { comMedias, errosDasBarras, figuraSvg, pxDaFigura } from "@/lib/chat/figura";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";

const salvar = (url: string, nome: string) => { const a = document.createElement("a"); a.href = url; a.download = nome; a.click(); };
/** a figura de impressão (lib/chat/figura): SVG direto, ou PNG a 300 pontos por polegada desenhado a partir dele */
function baixarFigura(svg: string, titulo: string, como: "svg" | "png") {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  if (como === "svg") { salvar(url, nomeDoArquivo(titulo, "svg")); setTimeout(() => URL.revokeObjectURL(url), 1000); return; }
  const img = new Image();
  img.onload = () => {
    const { largura, altura } = pxDaFigura(85, 60), c = document.createElement("canvas");
    c.width = largura; c.height = altura;
    c.getContext("2d")?.drawImage(img, 0, 0, largura, altura);
    c.toBlob((b) => { if (b) { const u = URL.createObjectURL(b); salvar(u, nomeDoArquivo(titulo, "png")); setTimeout(() => URL.revokeObjectURL(u), 1000); } URL.revokeObjectURL(url); }, "image/png");
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}

export default function GraficoDados({ json, propria }: { json: string; /** os números vêm de um arquivo da pessoa, contados pelo código (painel de dados) */ propria?: boolean }) {
  const r = useMemo(() => parseGraficoDados(comMedias(json)), [json]);
  const e = useMemo(() => errosDasBarras(json), [json]);
  if (!r.ok) {
    return (
      <div className="my-2 rounded-xl border border-amber-300/50 bg-amber-50/60 dark:bg-amber-400/[0.07] px-3 py-2 text-[12px] text-amber-800 dark:text-amber-200">
        Não consegui desenhar este gráfico ({r.erro}).
      </div>
    );
  }
  const g = r.grafico;
  const max = Math.max(...g.pontos.map((p, i) => e?.erros[i]?.alto ?? p.valor));
  const u = (g.unidade ?? "").trimEnd();
  return (
    <figure data-grafico-dados className="my-3 w-full max-w-[560px] px-3.5 py-3 rounded-2xl bg-white/45 dark:bg-white/[0.045] border border-slate-200 dark:border-white/10">
      <figcaption className="text-[0.8em] font-semibold text-slate-900 dark:text-white mb-2.5">{g.titulo}</figcaption>
      <ul className="m-0 p-0 list-none flex flex-col gap-2 sm:gap-1.5" aria-label={g.titulo}>
        {g.pontos.map((p, i) => {
          const pct = max > 0 ? (p.valor / max) * 100 : 0;
          const er = e?.erros[i] ?? null;
          const valor = `${numeroBR(p.valor)}${u}${er ? ` (${numeroBR(er.baixo)} a ${numeroBR(er.alto)})` : ""}`;
          return (
            <li key={i} data-barra className="grid grid-cols-1 sm:grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)] sm:items-center gap-x-2.5 gap-y-0.5">
              <span className="text-[0.82em] text-slate-600 dark:text-white/65 sm:text-right truncate" title={p.label}>{p.label}</span>
              <span className="flex items-center gap-2 min-w-0">
                <span className="relative flex-1 min-w-0" aria-hidden="true">
                  {p.valor > 0 && (
                    <span data-barra-cheia className="block h-3 rounded-r-[4px]" style={{ width: `${pct.toFixed(2)}%`, minWidth: 3, background: COR_SERIE }} />
                  )}
                  {er && max > 0 && (
                    <span data-haste className="absolute top-1/2 h-2 -translate-y-1/2 border-x border-slate-900 dark:border-white" style={{ left: `${((er.baixo / max) * 100).toFixed(2)}%`, width: `${(((er.alto - er.baixo) / max) * 100).toFixed(2)}%` }}>
                      <span className="absolute left-0 right-0 top-1/2 border-t border-slate-900 dark:border-white" />
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-[0.82em] font-semibold tabular-nums text-slate-900 dark:text-white">{valor}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="m-0 mt-2 text-[0.72em] text-slate-600 dark:text-white/60">{e ? `Hastes: ${e.tipo}. ` : ""}Fonte: {g.fonte}{propria ? "" : " · números citados pela Aura"}</p>
      <p className="m-0 mt-1.5 flex gap-3 text-[0.72em]">
        <button type="button" className="underline underline-offset-2 text-slate-600 dark:text-white/60 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60" onClick={() => baixarFigura(figuraSvg(g, e), g.titulo, "svg")}>Baixar a figura (SVG)</button>
        <button type="button" className="underline underline-offset-2 text-slate-600 dark:text-white/60 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60" onClick={() => baixarFigura(figuraSvg(g, e), g.titulo, "png")}>PNG para impressão</button>
      </p>
    </figure>
  );
}
