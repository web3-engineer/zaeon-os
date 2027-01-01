"use client";
/** "Dá para cortar?" e "Dá para imprimir?": a triagem de fabricação da bancada, fechada por padrão.
 *  As regras e os limites de referência estão em lib/cad/fabricacao. Nada sai do aparelho. */
import { useState } from "react";
import { FILAMENTOS, MESA_PADRAO, PROCESSOS, conferirCorte, conferirImpressao, processoPorId } from "@/lib/cad/fabricacao";
import type { Perfil } from "@/lib/cad/perfil2d";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const caixa = "mt-3 rounded-lg border border-slate-200 p-3 text-[13px] text-slate-600 dark:border-white/10 dark:text-white/60";
const resumo = "cursor-pointer select-none text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 rounded w-fit";
const n = (v: number, casas = 1) => v.toLocaleString("pt-BR", { maximumFractionDigits: casas });
const peso = (g: number) => (g >= 1000 ? `${n(g / 1000, 2)} kg` : `${n(g, 1)} g`);
const NOTA = "Os limites são valores de referência. A oficina ou o manual da sua máquina têm os números que valem.";

function Listas({ problemas, avisos, tudoCerto }: { problemas: string[]; avisos: string[]; tudoCerto: string }) {
  return (<>
    {problemas.length ? <ul role="alert" className="mt-2 list-disc pl-5 text-red-700 dark:text-red-300">{problemas.map((x) => <li key={x}>{x}</li>)}</ul> : <p role="status" className="mt-2 text-emerald-700 dark:text-emerald-300">{tudoCerto}</p>}
    {avisos.length ? <ul className="mt-2 list-disc pl-5 text-amber-700 dark:text-amber-300">{avisos.map((x) => <li key={x}>{x}</li>)}</ul> : null}
  </>);
}

export function DaParaCortar({ perfil }: { perfil: Perfil }) {
  const [id, setId] = useState(PROCESSOS[0].id), proc = processoPorId(id), r = conferirCorte(perfil, proc);
  return (
    <details data-da-para-cortar className={caixa}>
      <summary className={resumo}>Dá para cortar?</summary>
      <label className="mt-3 flex w-fit flex-col gap-1">Como vai ser cortada
        <select value={id} onChange={(e) => setId(e.target.value)} className={campo}>{PROCESSOS.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
      </label>
      <Listas problemas={r.problemas} avisos={r.avisos} tudoCerto={`Nada impede o corte em ${proc.nome.toLowerCase()}.`} />
      {r.comprimentoDeCorte > 0 ? (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div><dt>Comprimento de corte</dt><dd className="font-mono text-slate-900 dark:text-white">{n(r.comprimentoDeCorte)} mm</dd></div>
          <div><dt>Perfurações</dt><dd className="font-mono text-slate-900 dark:text-white">{r.perfuracoes}</dd></div>
          <div><dt>Área da peça</dt><dd className="font-mono text-slate-900 dark:text-white">{n(r.areaMm2 / 100, 1)} cm²</dd></div>
          {r.massaG !== undefined ? <div><dt>Peso ({r.material})</dt><dd className="font-mono text-slate-900 dark:text-white">{peso(r.massaG)}</dd></div> : null}
        </dl>
      ) : null}
      <p className="mt-2">{NOTA}</p>
    </details>
  );
}

export function DaParaImprimir({ volumeMm3, tamanho }: { volumeMm3: number; tamanho: [number, number, number] }) {
  const [filamento, setFilamento] = useState("pla"), [mesa, setMesa] = useState<[number, number, number]>(MESA_PADRAO), [preco, setPreco] = useState(Number.NaN);
  const r = conferirImpressao({ volumeMm3, tamanho, filamento, mesa, precoPorKg: preco });
  const lado = (i: 0 | 1 | 2, rotulo: string) => (<label className="flex flex-col gap-1">{rotulo}<input type="number" min={1} value={Number.isFinite(mesa[i]) ? mesa[i] : ""} onChange={(e) => setMesa((m) => m.map((v, j) => (j === i ? e.target.valueAsNumber : v)) as [number, number, number])} className={`${campo} w-24`} /></label>);
  return (
    <details data-da-para-imprimir className={caixa}>
      <summary className={resumo}>Dá para imprimir?</summary>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">Material
          <select value={filamento} onChange={(e) => setFilamento(e.target.value)} className={campo}>{Object.entries(FILAMENTOS).map(([k, f]) => <option key={k} value={k}>{f.nome}</option>)}</select>
        </label>
        {lado(0, "Mesa: largura (mm)")}{lado(1, "Profundidade (mm)")}{lado(2, "Altura (mm)")}
        <label className="flex flex-col gap-1">Preço do quilo (opcional)<input type="number" min={0} value={Number.isFinite(preco) ? preco : ""} onChange={(e) => setPreco(e.target.valueAsNumber)} className={`${campo} w-28`} /></label>
      </div>
      <Listas problemas={r.problemas} avisos={r.avisos} tudoCerto="A peça cabe na impressora." />
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div><dt>Material, no máximo</dt><dd className="font-mono text-slate-900 dark:text-white">{peso(r.massaMaxG)}</dd></div>
        <div><dt>Filamento, no máximo</dt><dd className="font-mono text-slate-900 dark:text-white">{n(r.filamentoMaxM, 2)} m</dd></div>
        {r.custoMax !== undefined ? <div><dt>Custo do material, no máximo</dt><dd className="font-mono text-slate-900 dark:text-white">{r.custoMax.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</dd></div> : null}
      </dl>
      <p className="mt-2">A conta é da peça maciça. Com preenchimento parcial a impressora gasta menos. O tempo de impressão não é estimado aqui: depende do fatiador. {NOTA}</p>
    </details>
  );
}
