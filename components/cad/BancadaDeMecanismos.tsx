"use client";
/** Bancada de mecanismos: um braço de duas juntas que se move na tela e sai em URDF (o formato dos simuladores de robótica),
 *  e a leitura da saída de um teste. Tudo calculado aqui no aparelho, sem enviar nada. */
import { useMemo, useState } from "react";
import { conferirRobo, posicoesNoPlano, roboEmMjcf, roboEmUrdf, type Robo } from "@/lib/cad/robo";
import { lerSaidaDeTeste } from "@/lib/octa/tdd";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";

const baixar = (nome: string, texto: string, tipo: string) => { const u = URL.createObjectURL(new Blob([texto], { type: tipo })); const a = document.createElement("a"); a.href = u; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 disabled:opacity-50 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const h2 = "text-xl font-bold text-slate-900 dark:text-white";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const graus = (rad: number) => Math.round((rad * 180) / Math.PI);

/** braço plano: base fixa, braço e antebraço; medidas em milímetros na tela, metros no arquivo */
export function bracoDeDuasJuntas(bracoMm: number, antebracoMm: number): Robo {
  const a = bracoMm / 1000, b = antebracoMm / 1000;
  return { nome: "braco", pecas: [{ nome: "base", caixa: [0.08, 0.08, 0.04], massa: 1 }, { nome: "braco", caixa: [a, 0.03, 0.03], massa: 0.4 }, { nome: "antebraco", caixa: [b, 0.025, 0.025], massa: 0.25 }],
    juntas: [{ nome: "ombro", tipo: "giratoria", pai: "base", filho: "braco", origem: [0, 0, 0.04], eixo: [0, 0, 1], limite: { min: -1.57, max: 1.57 } }, { nome: "cotovelo", tipo: "giratoria", pai: "braco", filho: "antebraco", origem: [a, 0, 0], eixo: [0, 0, 1], limite: { min: -2.4, max: 2.4 } }] };
}
export function BracoEmUrdf() {
  const [bracoMm, setBracoMm] = useState(300), [anteMm, setAnteMm] = useState(250), [ombro, setOmbro] = useState(0.6), [cotovelo, setCotovelo] = useState(-0.9);
  const valido = bracoMm > 0 && anteMm > 0 && bracoMm <= 2000 && anteMm <= 2000;
  const robo = useMemo(() => bracoDeDuasJuntas(bracoMm, anteMm), [bracoMm, anteMm]);
  const erros = valido ? conferirRobo(robo) : ["Os comprimentos precisam ficar entre 1 e 2000 mm."];
  const p = posicoesNoPlano(robo, { ombro, cotovelo }), b = p.braco, a = p.antebraco;
  const ponta = a ? { x: a.x + Math.cos(a.angulo) * anteMm / 1000, y: a.y + Math.sin(a.angulo) * anteMm / 1000 } : null;
  const alcance = (bracoMm + anteMm) / 1000, k = 150 / (alcance || 1), X = (x: number) => 180 + x * k, Y = (y: number) => 180 - y * k;
  const mm = (m: number) => Math.round(m * 1000).toLocaleString("pt-BR");
  return (
    <section aria-labelledby="braco">
      <h2 id="braco" className={h2}>Braço de duas juntas</h2>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className={rot}>Braço (mm)<input type="number" value={bracoMm} onChange={(e) => setBracoMm(e.target.valueAsNumber)} className={`${campo} w-24`} /></label>
        <label className={rot}>Antebraço (mm)<input type="number" value={anteMm} onChange={(e) => setAnteMm(e.target.valueAsNumber)} className={`${campo} w-24`} /></label>
        <label className={rot}>Ombro: {graus(ombro)}°<input type="range" min={-1.57} max={1.57} step={0.01} value={ombro} onChange={(e) => setOmbro(e.target.valueAsNumber)} className="w-44" /></label>
        <label className={rot}>Cotovelo: {graus(cotovelo)}°<input type="range" min={-2.4} max={2.4} step={0.01} value={cotovelo} onChange={(e) => setCotovelo(e.target.valueAsNumber)} className="w-44" /></label>
      </div>
      {erros.length ? <ul role="alert" className="mt-3 list-disc pl-5 text-sm text-amber-700 dark:text-amber-300">{erros.map((e) => <li key={e}>{e}</li>)}</ul> : null}
      {!erros.length && b && a && ponta ? (<>
        <svg viewBox="0 0 360 360" role="img" aria-label={`Braço com o ombro em ${graus(ombro)} graus e o cotovelo em ${graus(cotovelo)} graus`} className="mt-4 w-full max-w-sm rounded-lg bg-white">
          <circle cx="180" cy="180" r="150" fill="none" stroke="#dfe6ee" strokeDasharray="4 6" />
          <line x1={X(b.x)} y1={Y(b.y)} x2={X(a.x)} y2={Y(a.y)} stroke="#101820" strokeWidth="10" strokeLinecap="round" />
          <line x1={X(a.x)} y1={Y(a.y)} x2={X(ponta.x)} y2={Y(ponta.y)} stroke="#0a7d8c" strokeWidth="8" strokeLinecap="round" />
          <rect x="166" y="166" width="28" height="28" rx="4" fill="#52606d" /><circle cx={X(a.x)} cy={Y(a.y)} r="5" fill="#fff" stroke="#101820" strokeWidth="2" /><circle cx={X(ponta.x)} cy={Y(ponta.y)} r="6" fill="#0a7d8c" />
        </svg>
        <p aria-live="polite" className="mt-2 text-sm text-slate-600 dark:text-white/60">Ponta a {mm(ponta.x)} mm para a frente e {mm(ponta.y)} mm para o lado. O círculo tracejado é o alcance máximo, de {mm(alcance)} mm.</p>
      </>) : null}
      <div className="mt-3 flex flex-wrap gap-2"><button type="button" className={bt} disabled={erros.length > 0} onClick={() => baixar(nomeDoArquivo("braco", "urdf"), roboEmUrdf(robo), "application/xml")}>Baixar a descrição (URDF)</button>
        <button type="button" className={bt} disabled={erros.length > 0} title="O formato do simulador MuJoCo, com um motor de posição em cada junta" onClick={() => { const m = roboEmMjcf(robo); if (m) baixar(nomeDoArquivo("braco", "xml"), m, "application/xml"); }}>Baixar para o MuJoCo (MJCF)</button></div>
    </section>
  );
}
export function LeituraDeTeste() {
  const [saida, setSaida] = useState("");
  const r = useMemo(() => (saida.trim() ? lerSaidaDeTeste(saida.slice(0, 200_000)) : null), [saida]);
  return (
    <section aria-labelledby="teste">
      <h2 id="teste" className={h2}>Leitura de uma rodada de teste</h2>
      <label className={`${rot} mt-3`}>Cole a saída do vitest, jest, pytest ou go test<textarea value={saida} onChange={(e) => setSaida(e.target.value)} rows={5} spellCheck={false} className={`${campo} w-full max-w-3xl font-mono`} /></label>
      <p aria-live="polite" className="mt-3 text-sm text-slate-700 dark:text-white/75">{!saida.trim() ? "Nada colado ainda." : !r ? "Não reconheci essa saída. Cole o resumo final da rodada, com a linha que conta os testes." : `${r.passaram} ${r.passaram === 1 ? "passou" : "passaram"}, ${r.falharam} ${r.falharam === 1 ? "falhou" : "falharam"}${r.cobertura != null ? `, cobertura de ${r.cobertura}%` : ""}. ${r.falharam ? "Rodada vermelha." : r.passaram ? "Rodada verde." : "Nenhum teste rodou."}`}</p>
    </section>
  );
}
