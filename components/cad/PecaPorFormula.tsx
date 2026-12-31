"use client";
/** Peça por fórmula: escolhe um modelo, mexe nos controles e baixa o arquivo para impressão 3D (STL).
 *  A malha é calculada aqui no aparelho (lib/cad/implicito); nada é enviado. */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { MAX_DETALHE, MIN_DETALHE, MODELOS, TIPO_STL, malhar, medir, modeloPorId, stlBinario, valoresValidos, vistaIsometrica, type Valores } from "@/lib/cad/implicito";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";
import { DaParaImprimir } from "./ConferirFabricacao";

const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 disabled:opacity-50 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const numero = (n: number, casas = 1) => n.toLocaleString("pt-BR", { maximumFractionDigits: casas });

export default function PecaPorFormula() {
  const [id, setId] = useState(MODELOS[0].id), modelo = modeloPorId(id);
  const [porModelo, setPorModelo] = useState<Record<string, Valores>>({});
  const [detalhe, setDetalhe] = useState(36);
  const valores = useMemo(() => valoresValidos(modelo, porModelo[id]), [modelo, porModelo, id]);
  const avisos = modelo.conferir?.(valores) ?? [];
  // a malha pesada (a treliça passa de cem mil triângulos) é refeita depois do controle se mexer, para ele não travar
  const valoresDaMalha = useDeferredValue(valores), detalheDaMalha = useDeferredValue(detalhe);
  const malha = useMemo(() => malhar(modelo, valoresDaMalha, detalheDaMalha), [modelo, valoresDaMalha, detalheDaMalha]);
  const refazendo = valoresDaMalha !== valores || detalheDaMalha !== detalhe;
  const medidas = useMemo(() => medir(malha), [malha]);
  // o tamanho mostrado é o de projeto; a malha, por ser de triângulos, fica uma fração de milímetro menor nas curvas
  const tamanho = modelo.meiaCaixa(valores).map((h) => 2 * h);
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = tela.current, ctx = c?.getContext?.("2d"); if (!c || !ctx) return;
    const faces = vistaIsometrica(malha), L = c.width, A = c.height;
    ctx.clearRect(0, 0, L, A); if (!faces.length) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const f of faces) for (let i = 0; i < 6; i += 2) { x0 = Math.min(x0, f.pontos[i]); x1 = Math.max(x1, f.pontos[i]); y0 = Math.min(y0, f.pontos[i + 1]); y1 = Math.max(y1, f.pontos[i + 1]); }
    const e = Math.min((L - 40) / Math.max(1e-6, x1 - x0), (A - 40) / Math.max(1e-6, y1 - y0)), dx = L / 2 - ((x0 + x1) / 2) * e, dy = A / 2 - ((y0 + y1) / 2) * e;
    for (const f of faces) {
      const tom = Math.round(60 + 170 * f.luz), cor = `rgb(${Math.round(tom * 0.52)},${Math.round(tom * 0.86)},${tom})`;
      ctx.beginPath(); ctx.moveTo(f.pontos[0] * e + dx, f.pontos[1] * e + dy); ctx.lineTo(f.pontos[2] * e + dx, f.pontos[3] * e + dy); ctx.lineTo(f.pontos[4] * e + dx, f.pontos[5] * e + dy); ctx.closePath();
      ctx.fillStyle = cor; ctx.strokeStyle = cor; ctx.lineWidth = 0.6; ctx.fill(); ctx.stroke();
    }
  }, [malha]);

  const baixar = () => {
    const u = URL.createObjectURL(new Blob([stlBinario(malha, modelo.nome) as BlobPart], { type: TIPO_STL }));
    const a = document.createElement("a"); a.href = u; a.download = nomeDoArquivo(`peca-${modelo.id}`, "stl"); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
  const pronto = medidas.fechada && medidas.triangulos > 0;

  return (
    <section aria-labelledby="peca-formula" data-peca-por-formula>
      <h2 id="peca-formula" className="text-xl font-bold text-slate-900 dark:text-white">Peça por fórmula, para impressão 3D</h2>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Escolha a forma, ajuste as medidas nos controles e baixe o arquivo que a impressora lê. As medidas são em milímetros.</p>
      <div className="mt-4 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col gap-3 text-[13px] text-slate-600 dark:text-white/60">
          <label className="flex flex-col gap-1">Forma
            <select value={id} onChange={(e) => setId(e.target.value)} className="rounded border border-slate-300 bg-transparent px-2 py-1.5 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">
              {MODELOS.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </label>
          <p>{modelo.paraQue}</p>
          {modelo.parametros.map((p) => (
            <label key={p.chave} className="flex flex-col gap-1">
              <span className="flex justify-between"><span>{p.nome}</span><output className="font-mono text-slate-900 dark:text-white">{numero(valores[p.chave])}{p.unidade ? ` ${p.unidade}` : ""}</output></span>
              <input type="range" min={p.min} max={p.max} step={p.passo} value={valores[p.chave]} aria-label={p.nome} onChange={(e) => setPorModelo((a) => ({ ...a, [id]: { ...valores, [p.chave]: e.target.valueAsNumber } }))} className="accent-cyan-500" />
            </label>
          ))}
          <label className="flex flex-col gap-1">
            <span className="flex justify-between"><span>Detalhe da malha</span><output className="font-mono text-slate-900 dark:text-white">{detalhe}</output></span>
            <input type="range" min={MIN_DETALHE} max={MAX_DETALHE} step={2} value={detalhe} aria-label="Detalhe da malha" onChange={(e) => setDetalhe(e.target.valueAsNumber)} className="accent-cyan-500" />
          </label>
        </div>
        <div>
          <canvas ref={tela} width={640} height={440} role="img" aria-label={`Prévia de ${modelo.nome}, com ${numero(tamanho[0])} por ${numero(tamanho[1])} por ${numero(tamanho[2])} milímetros`} className="w-full rounded-lg bg-slate-100 dark:bg-white/5" />
          <dl data-medidas className="mt-3 grid grid-cols-3 gap-2 text-[13px] text-slate-600 dark:text-white/60">
            <div><dt>Tamanho</dt><dd className="font-mono text-slate-900 dark:text-white">{numero(tamanho[0])} × {numero(tamanho[1])} × {numero(tamanho[2])} mm</dd></div>
            <div><dt>Volume de material</dt><dd className="font-mono text-slate-900 dark:text-white">{numero(medidas.volumeMm3 / 1000, 2)} cm³</dd></div>
            <div><dt>Triângulos</dt><dd className="font-mono text-slate-900 dark:text-white">{refazendo ? "refazendo…" : medidas.triangulos.toLocaleString("pt-BR")}</dd></div>
          </dl>
        </div>
      </div>
      {avisos.length ? <ul role="alert" className="mt-3 list-disc pl-5 text-sm text-amber-700 dark:text-amber-300">{avisos.map((a) => <li key={a}>{a}</li>)}</ul> : null}
      {!pronto ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">Com estas medidas a peça não fecha. Mude os controles para baixar.</p> : null}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className={bt} disabled={!pronto || refazendo} onClick={baixar}>Baixar para impressão 3D (STL)</button>
        <span className="text-[13px] text-slate-500 dark:text-white/50">Abra o arquivo no fatiador da sua impressora e confira antes de imprimir.</span>
      </div>
      {pronto && !refazendo ? <DaParaImprimir volumeMm3={medidas.volumeMm3} tamanho={tamanho as [number, number, number]} /> : null}
    </section>
  );
}
