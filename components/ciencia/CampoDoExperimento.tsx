"use client";
/** Campo de um experimento: a descrição é lida e a tela diz a área, as palavras que decidiram e o que um
 *  especialista daquela área confere (lib/scholar/campoDoExperimento). Por regra, sem modelo. Fechado por padrão. */
import { useMemo, useState } from "react";
import { CONFERE, NOME_CAMPO, campoDoExperimento, encaminhamentoEmTexto } from "@/lib/scholar/campoDoExperimento";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function CampoDoExperimento() {
  const [texto, setTexto] = useState(""), [recado, setRecado] = useState("");
  const e = useMemo(() => (texto.trim() ? campoDoExperimento(texto) : null), [texto]);
  const copiar = async () => { if (!e) return; try { await navigator.clipboard.writeText(encaminhamentoEmTexto(e)); setRecado("Lista copiada."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-campo-do-experimento>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">O que a área exige do experimento</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cada área tem suas exigências para aceitar um resultado. Descreva o experimento; eu digo de que área ele é e o que um especialista dela conferiria.</p>
      <label className={`${rot} mt-3`}>Descrição do experimento
        <textarea value={texto} onChange={(ev) => setTexto(ev.target.value)} rows={4} className={`${campo} w-full max-w-2xl`} />
      </label>
      {e && !e.escolhidos.length ? <p role="status" className="mt-3 max-w-2xl text-sm text-amber-700 dark:text-amber-300">Não deu para dizer a área só pela descrição. Conte o que será medido e com que método.</p> : null}
      {e && e.escolhidos.length ? (
        <div className="mt-3 max-w-2xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{e.motivo === "dividido" ? `O experimento fica entre ${e.escolhidos.map((c) => NOME_CAMPO[c]).join(" e ")}.` : `Área: ${NOME_CAMPO[e.escolhidos[0]]}.`}</p>
          {e.escolhidos.map((c) => (
            <div key={c} data-area={c} className="mt-2">
              <p className="text-[13px]">{NOME_CAMPO[c]}, pelas palavras: {e.ranking.find((r) => r.campo === c)!.termos.join(", ")}.</p>
              <ul className="mt-1 list-disc pl-5">{CONFERE[c].map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          ))}
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar como lista de conferência</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">A área sai das palavras do texto, por regra, e cobre cinco áreas. Não há um agente especialista executando o experimento; a lista é o mínimo, não substitui quem é da área.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
