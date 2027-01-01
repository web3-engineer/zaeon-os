"use client";
/** Sinais de uma corrida de experimento: o registro colado é lido e a tela aponta onde a corrida devia ter parado
 *  (lib/scholar/sinaisDaCorrida). Só lê; não roda nem conserta. Fechado por padrão. */
import { useMemo, useState } from "react";
import { leituraEmTexto, lerCorrida } from "@/lib/scholar/sinaisDaCorrida";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function SinaisDaCorrida() {
  const [texto, setTexto] = useState(""), [recado, setRecado] = useState("");
  const l = useMemo(() => (texto.trim() ? lerCorrida(texto) : null), [texto]), depois = l?.pararNaLinha ? l.linhas - l.pararNaLinha : 0;
  const copiar = async () => { if (!l) return; try { await navigator.clipboard.writeText(leituraEmTexto(l)); setRecado("Leitura copiada."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-sinais-da-corrida>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Onde a corrida devia ter parado</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para saber se um treino desandou e em que ponto. Cole o registro da corrida; eu procuro valor que virou NaN ou infinito, perda que explodiu, métrica fora da faixa e série que não muda.</p>
      <label className={`${rot} mt-3`}>Registro da corrida, com pares como loss=0.42 ou acc: 0.91
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} spellCheck={false} className={`${campo} w-full max-w-2xl font-mono`} />
      </label>
      {l && !l.series.length ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">Não achei nenhum par nome=valor no registro.</p> : null}
      {l && l.series.length ? (
        <div className="mt-3 max-w-2xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{l.pararNaLinha ? `A corrida devia ter parado na linha ${l.pararNaLinha} de ${l.linhas}; ${depois} ${depois === 1 ? "linha veio" : "linhas vieram"} depois.` : l.sinais.length ? "Nada que barre a corrida, mas há pontos de atenção." : "Nenhum sinal de problema nas séries lidas."}</p>
          <p className="mt-1 text-[13px]" data-series>Séries lidas: {l.series.map((s) => `${s.nome} (${s.pontos})`).join(", ")}.</p>
          {l.sinais.length ? <ul data-sinais className="mt-2 list-disc pl-5">{l.sinais.map((s, i) => <li key={i} className={s.gravidade === "barra" ? "text-rose-700 dark:text-rose-300" : "text-amber-700 dark:text-amber-300"}>Linha {s.linha}, {s.gravidade === "barra" ? "barra" : "atenção"}: {s.texto}</li>)}</ul> : null}
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar a leitura</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Não achar sinal não prova que a corrida está boa: só olho os números do registro. Eu não rodo o experimento, não o conserto e não tento de novo.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
