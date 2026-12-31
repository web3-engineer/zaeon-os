"use client";
/** Validação de método analítico: curva de calibração, repetições e valor esperado viram linearidade, limites,
 *  precisão e exatidão, com o relatório para baixar. Contas no aparelho (lib/docs/validacaoDeMetodo). Fechada por padrão. */
import { useMemo, useState } from "react";
import { relatorioDaValidacao, validarMetodo } from "@/lib/docs/validacaoDeMetodo";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const N = "font-mono text-slate-900 dark:text-white";
const num = (v: number | null, casas = 4) => (v !== null && Number.isFinite(v) ? Number(v.toPrecision(casas)).toLocaleString("pt-BR", { maximumFractionDigits: 8 }) : "sem valor");
const EX_CURVA = "1\t2,1\n2\t3,9\n3\t6,2\n4\t7,8\n5\t10,1", EX_REPS = "99,8 100,2 100,1 99,9 100,0 100,3";

export default function ValidacaoDeMetodo() {
  const [metodo, setMetodo] = useState(""), [curva, setCurva] = useState(""), [reps, setReps] = useState(""), [esperado, setEsperado] = useState(Number.NaN);
  const vazio = !curva.trim() && !reps.trim(), v = useMemo(() => (vazio ? null : validarMetodo({ curva, repeticoes: reps, esperado })), [vazio, curva, reps, esperado]), boa = v && !("erro" in v) ? v : null;
  const baixar = () => { if (!boa) return; const u = URL.createObjectURL(new Blob([relatorioDaValidacao(boa, { metodo })], { type: "text/markdown;charset=utf-8" })), a = document.createElement("a"); a.href = u; a.download = nomeDoArquivo("validacao-do-metodo", "md"); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  return (
    <details data-validacao-de-metodo>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Validação de método analítico</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole a curva de calibração e as repetições de uma amostra. Saem a linearidade, os limites de detecção e de quantificação, a precisão e a exatidão.</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className={rot}>Curva de calibração: concentração e resposta, um ponto por linha<textarea value={curva} onChange={(e) => setCurva(e.target.value)} rows={7} spellCheck={false} className={`${campo} font-mono`} /></label>
        <div className="flex flex-col gap-3">
          <label className={rot}>Repetições da mesma amostra<textarea value={reps} onChange={(e) => setReps(e.target.value)} rows={3} spellCheck={false} className={`${campo} font-mono`} /></label>
          <label className={rot}>Valor esperado da amostra (opcional, para a exatidão)<input type="number" value={Number.isFinite(esperado) ? esperado : ""} onChange={(e) => setEsperado(e.target.valueAsNumber)} className={`${campo} w-40`} /></label>
          <label className={rot}>Nome do método (opcional, vai no relatório)<input value={metodo} onChange={(e) => setMetodo(e.target.value)} maxLength={120} className={campo} /></label>
        </div>
      </div>
      {vazio ? <button type="button" onClick={() => { setCurva(EX_CURVA); setReps(EX_REPS); setEsperado(100); }} className="mt-2 rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Usar dados de exemplo</button> : null}
      {v && "erro" in v ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">{v.erro}</p> : null}
      {boa ? (
        <div className="mt-4 text-sm text-slate-700 dark:text-white/75">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
            {boa.linearidade ? (<>
              <div><dt>Reta</dt><dd className={N}>{num(boa.linearidade.inclinacao, 5)} × c {boa.linearidade.intercepto < 0 ? "−" : "+"} {num(Math.abs(boa.linearidade.intercepto), 5)}</dd></div>
              <div><dt>r²</dt><dd className={N}>{num(boa.linearidade.r2, 5)}</dd></div>
              <div><dt>Desvio dos resíduos</dt><dd className={N}>{num(boa.linearidade.desvioDosResiduos)}</dd></div>
              <div><dt>Limite de detecção</dt><dd className={N}>{num(boa.linearidade.ld)}</dd></div>
              <div><dt>Limite de quantificação</dt><dd className={N}>{num(boa.linearidade.lq)}</dd></div>
            </>) : null}
            {boa.precisao ? <div><dt>Desvio padrão relativo</dt><dd className={N}>{num(boa.precisao.dpr, 3)}%</dd></div> : null}
            {boa.exatidao ? <div><dt>Recuperação</dt><dd className={N}>{boa.exatidao.recuperacao.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</dd></div> : null}
          </dl>
          {boa.achados.length ? <ul data-vereditos className="mt-3 flex flex-col gap-1">{boa.achados.map((a) => <li key={a.texto}><span className={a.ok ? "font-semibold text-emerald-700 dark:text-emerald-300" : "font-semibold text-red-700 dark:text-red-300"}>{a.ok ? "Atende" : "Não atende"}.</span> {a.texto}</li>)}</ul> : null}
          <details className="mt-3 text-[13px] text-slate-600 dark:text-white/60">
            <summary className="w-fit cursor-pointer select-none rounded font-semibold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">O que ter em conta ({boa.avisos.length})</summary>
            <ul className="mt-1 list-disc pl-5">{boa.avisos.map((a) => <li key={a}>{a}</li>)}</ul>
          </details>
          <button type="button" onClick={baixar} className="mt-3 rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Baixar o relatório</button>
        </div>
      ) : null}
    </details>
  );
}
