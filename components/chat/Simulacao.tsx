"use client";
/**
 * Simulacao — o bloco ```simulacao desenhado: a curva muda na hora com os controles e um ponto a percorre (o Play), dizendo
 * o valor em cada lugar. A janela dos eixos não se mexe: é a curva que se mexe. A curva dos valores iniciais fica apagada
 * atrás, para comparar. Validação e conta em lib/chat/simulacao.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { marcas } from "@/lib/chat/grafico";
import { parseSimulacao, tracar, valoresIniciais, type SimulacaoSpec } from "@/lib/chat/simulacao";
import { NOME_DO_PALPITE, PALPITES, montarPrevisao, type Palpite, type Previsao } from "@/lib/chat/simulacaoPrever";
import { CORES, fmtNum } from "./GraficoFuncao";

const W = 560, H = 320, M = { l: 52, r: 16, t: 16, b: 44 }, VOLTA_MS = 5000;

export default function Simulacao({ json }: { json: string }) {
  const r = useMemo(() => parseSimulacao(json), [json]);
  if (!r.ok) {
    return (
      <div className="my-2 rounded-xl border border-amber-300/50 bg-amber-50/60 dark:bg-amber-400/[0.07] px-3 py-2 text-[12px] text-amber-800 dark:text-amber-200">
        Não consegui montar esta simulação ({r.erro}).
      </div>
    );
  }
  return <Painel key={json} spec={r.spec} />;
}

const com = (n: number, unidade: string) => `${fmtNum(n)}${unidade ? ` ${unidade}` : ""}`;
const eixo = (e: { rotulo: string; unidade: string }) => (e.unidade ? `${e.rotulo} (${e.unidade})` : e.rotulo);

function Painel({ spec }: { spec: SimulacaoSpec }) {
  const id = `z-sim-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const iniciais = useMemo(() => valoresIniciais(spec), [spec]);
  const [v, setV] = useState(iniciais);
  // começa no meio do que se vê (a bola já caiu na metade do eixo: o meio seria um valor fora do quadro)
  const [onde, setOnde] = useState(() => {
    const [a, b] = spec.x.faixa, [c, d] = spec.y.faixa;
    const xs = spec.curvas.flatMap((k) => tracar(k, spec.x.faixa, valoresIniciais(spec)).flat()).filter(([, y]) => y >= c && y <= d).map(([x]) => (x - a) / (b - a));
    return xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0.5;
  });
  const [anda, setAnda] = useState(false);
  const quadro = useRef(0);
  useEffect(() => {
    if (!anda) return;
    let antes = performance.now();
    const passo = (t: number) => { const d = (t - antes) / VOLTA_MS; antes = t; setOnde((o) => (o + d) % 1); quadro.current = requestAnimationFrame(passo); };
    quadro.current = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro.current);
  }, [anda]);

  const [x0, x1] = spec.x.faixa, [y0, y1] = spec.y.faixa;
  const px = (x: number) => M.l + ((x - x0) / (x1 - x0)) * (W - M.l - M.r);
  const py = (y: number) => H - M.b - ((Math.max(y0 - (y1 - y0), Math.min(y1 + (y1 - y0), y)) - y0) / (y1 - y0)) * (H - M.t - M.b);
  const pontos = (t: [number, number][]) => t.map(([x, y]) => `${px(x).toFixed(1)},${py(y).toFixed(1)}`).join(" ");
  const curvas = useMemo(() => spec.curvas.map((c) => tracar(c, spec.x.faixa, v)), [spec, v]);
  const base = useMemo(() => spec.curvas.map((c) => tracar(c, spec.x.faixa, iniciais)), [spec, iniciais]);
  const mudou = spec.parametros.some((p) => v[p.nome] !== p.valor);
  const x = x0 + (x1 - x0) * onde, lidos = spec.curvas.map((c) => c.f(x, v));
  const reta = (a: number, b: number) => a <= 0 && b >= 0;
  // prever antes de mexer (lib/chat/simulacaoPrever): a pergunta sai da própria simulação; respondido, o controle vai para o valor novo
  const [vez, setVez] = useState(0), [feito, setFeito] = useState<{ p: Previsao; palpite: Palpite } | null>(null);
  const aberta = useMemo(() => montarPrevisao(spec, v, x, vez), [spec, v, x, vez]), pv = feito?.p ?? aberta;
  const responder = (palpite: Palpite) => { if (!aberta) return; setAnda(false); setFeito({ p: aberta, palpite }); setV((a) => ({ ...a, [aberta.parametro.nome]: aberta.para })); };

  return (
    <figure data-simulacao className="my-3 w-full max-w-[640px]">
      {spec.titulo && <figcaption className="mb-1.5 text-[13.5px] font-semibold">{spec.titulo}</figcaption>}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Simulação de ${spec.curvas.map((c) => c.rotulo).join(", ")}: ${eixo(spec.y)} por ${eixo(spec.x)}`} className="h-auto w-full rounded-xl border border-[color-mix(in_srgb,currentColor_18%,transparent)] text-slate-500 dark:text-white/50">
        <defs><clipPath id={id}><rect x={M.l} y={M.t} width={W - M.l - M.r} height={H - M.t - M.b} /></clipPath></defs>
        {marcas(x0, x1, 7).map((m) => <g key={`x${m}`}><line x1={px(m)} x2={px(m)} y1={M.t} y2={H - M.b} stroke="currentColor" strokeOpacity={0.14} /><text x={px(m)} y={H - M.b + 15} textAnchor="middle" fontSize={11} fill="currentColor">{fmtNum(m)}</text></g>)}
        {marcas(y0, y1, 5).map((m) => <g key={`y${m}`}><line y1={py(m)} y2={py(m)} x1={M.l} x2={W - M.r} stroke="currentColor" strokeOpacity={0.14} /><text x={M.l - 6} y={py(m) + 4} textAnchor="end" fontSize={11} fill="currentColor">{fmtNum(m)}</text></g>)}
        {reta(y0, y1) && <line x1={M.l} x2={W - M.r} y1={py(0)} y2={py(0)} stroke="currentColor" strokeOpacity={0.6} />}
        {reta(x0, x1) && <line y1={M.t} y2={H - M.b} x1={px(0)} x2={px(0)} stroke="currentColor" strokeOpacity={0.6} />}
        <text x={(M.l + W - M.r) / 2} y={H - 8} textAnchor="middle" fontSize={12} fill="currentColor">{eixo(spec.x)}</text>
        <text transform={`translate(13 ${(M.t + H - M.b) / 2}) rotate(-90)`} textAnchor="middle" fontSize={12} fill="currentColor">{eixo(spec.y)}</text>
        <g clipPath={`url(#${id})`} fill="none" strokeLinejoin="round" strokeLinecap="round">
          {mudou && base.map((ts, i) => ts.map((t, j) => <polyline key={`b${i}-${j}`} data-antes="" points={pontos(t)} stroke={CORES[i % CORES.length]} strokeWidth={1.6} strokeOpacity={0.35} strokeDasharray="5 5" />))}
          {curvas.map((ts, i) => ts.map((t, j) => <polyline key={`c${i}-${j}`} data-curva={i} points={pontos(t)} stroke={CORES[i % CORES.length]} strokeWidth={2.6} />))}
          {lidos.map((y, i) => (Number.isFinite(y) ? <circle key={i} cx={px(x)} cy={py(y)} r={6} fill={CORES[i % CORES.length]} stroke="white" strokeWidth={2} /> : null))}
        </g>
      </svg>
      <div className="mt-2 flex items-center gap-3">
        <button type="button" onClick={() => setAnda((a) => !a)} aria-label={anda ? "Pausar" : "Percorrer a curva"} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[color-mix(in_srgb,currentColor_35%,transparent)] outline-offset-2 hover:bg-[color-mix(in_srgb,currentColor_10%,transparent)] focus-visible:outline focus-visible:outline-2">
          {anda ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
        </button>
        <input type="range" min={0} max={1} step={0.005} value={onde} onChange={(e) => { setAnda(false); setOnde(Number(e.target.value)); }} aria-label={spec.x.rotulo} aria-valuetext={com(x, spec.x.unidade)} className="min-w-0 flex-1 accent-cyan-500" />
      </div>
      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] tabular-nums">
        <span>{spec.x.rotulo}: <b>{com(x, spec.x.unidade)}</b></span>
        {lidos.map((y, i) => <span key={i} className="inline-flex items-center gap-1.5"><i aria-hidden className="h-2 w-2 rounded-full" style={{ background: CORES[i % CORES.length] }} />{spec.curvas[i].rotulo}: <b>{!Number.isFinite(y) ? "não existe aqui" : y < y0 || y > y1 ? "fora do gráfico" : com(y, spec.y.unidade)}</b></span>)}
      </p>
      <div className="mt-3 grid gap-2.5">
        {spec.parametros.map((p) => (
          <label key={p.nome} className="grid gap-0.5 text-[13px]">
            <span className="flex justify-between gap-3"><span>{p.rotulo}</span><b className="tabular-nums">{com(v[p.nome], p.unidade)}</b></span>
            <input type="range" min={p.min} max={p.max} step={(p.max - p.min) / 100} value={v[p.nome]} onChange={(e) => setV((a) => ({ ...a, [p.nome]: Number(e.target.value) }))} aria-valuetext={com(v[p.nome], p.unidade)} className="w-full accent-cyan-500" />
          </label>
        ))}
      </div>
      {pv && (
        <details data-prever className="mt-3 text-[13px]">
          <summary className="w-fit cursor-pointer select-none rounded font-semibold outline-offset-2 focus-visible:outline focus-visible:outline-2">Prever antes de mexer</summary>
          <p className="mt-1.5">Sem mexer no controle: se {pv.parametro.rotulo} for de <b>{com(pv.de, pv.parametro.unidade)}</b> para <b>{com(pv.para, pv.parametro.unidade)}</b>, o valor de {spec.curvas[pv.curva].rotulo} em {spec.x.rotulo} = {com(pv.x, spec.x.unidade)} sobe, desce ou fica igual?</p>
          {feito ? (
            <>
              <p role="status" className="mt-1.5"><b>{feito.palpite === feito.p.resposta ? "Isso." : "Não foi."}</b> {feito.p.resposta === "igual" ? `Fica igual, em ${com(feito.p.antes, spec.y.unidade)}.` : `${NOME_DO_PALPITE[feito.p.resposta]}, de ${com(feito.p.antes, spec.y.unidade)} para ${com(feito.p.depois, spec.y.unidade)}.`} O controle já está no valor novo e a curva de antes ficou tracejada.</p>
              <button type="button" onClick={() => { setFeito(null); setVez((k) => k + 1); }} className="mt-1.5 rounded-full border border-[color-mix(in_srgb,currentColor_35%,transparent)] px-3 py-1 outline-offset-2 focus-visible:outline focus-visible:outline-2">Outra previsão</button>
            </>
          ) : (
            <div className="mt-1.5 flex flex-wrap gap-2">{PALPITES.map((q) => <button key={q} type="button" onClick={() => responder(q)} className="rounded-full border border-[color-mix(in_srgb,currentColor_35%,transparent)] px-3 py-1 outline-offset-2 hover:bg-[color-mix(in_srgb,currentColor_10%,transparent)] focus-visible:outline focus-visible:outline-2">{NOME_DO_PALPITE[q]}</button>)}</div>
          )}
        </details>
      )}
      {mudou && <button type="button" onClick={() => setV(iniciais)} className="mt-2 inline-flex items-center gap-1.5 rounded-full px-1 py-1 text-[13px] outline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2"><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Voltar ao começo</button>}
    </figure>
  );
}
