"use client";
/** Cadeia de passos sem modelo: um texto colado passa por passos ligados por "|" (lib/agent/cadeiaDePassos), com a
 *  contagem de linhas depois de cada passo. Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { PASSOS, rodarCadeia } from "@/lib/agent/cadeiaDePassos";

const MOSTRA = 200;
const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function CadeiaDePassos() {
  const [texto, setTexto] = useState(""), [cadeia, setCadeia] = useState(""), [recado, setRecado] = useState("");
  const r = useMemo(() => (texto.trim() && cadeia.trim() ? rodarCadeia(texto, cadeia) : null), [texto, cadeia]);
  const copiar = async () => { if (!r?.ok) return; try { await navigator.clipboard.writeText(r.linhas.join("\n")); setRecado("Resultado copiado, inteiro."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-cadeia-de-passos>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Encadear passos sem gastar modelo</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para tirar uma resposta de um registro ou de uma lista sem pedir a uma IA. Cole o texto e escreva os passos separados por barra; cada passo recebe o resultado do anterior.</p>
      <label className={`${rot} mt-3`}>Texto, uma linha por item
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={5} spellCheck={false} className={`${campo} w-full max-w-2xl font-mono`} />
      </label>
      <label className={`${rot} mt-2`}>Passos, como: filtrar erro | coluna 3 | contar | primeiros 5
        <input value={cadeia} onChange={(e) => setCadeia(e.target.value)} maxLength={2000} spellCheck={false} autoComplete="off" className={`${campo} w-full max-w-2xl font-mono`} />
      </label>
      <p className="mt-1 max-w-2xl text-[13px] text-slate-600 dark:text-white/60">Passos: {PASSOS.join(", ")}. Texto com espaço vai entre aspas.</p>
      {r && !r.ok ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">{r.erro}</p> : null}
      {r ? (
        <div className="mt-3 max-w-2xl text-sm text-slate-700 dark:text-white/75">
          {r.etapas.length ? <ol data-etapas className="list-decimal pl-6 text-[13px]">{r.etapas.map((e, i) => <li key={i}><code>{e.passo}</code>: {e.linhas} {e.linhas === 1 ? "linha" : "linhas"}</li>)}</ol> : null}
          {r.ok ? (<>
            <p role="status" className="mt-2 font-semibold text-slate-900 dark:text-white">{r.linhas.length ? (r.linhas.length === 1 ? "Sobrou 1 linha." : `Sobraram ${r.linhas.length} linhas.`) : "Não sobrou nenhuma linha."}{r.linhas.length > MOSTRA ? ` Mostro as primeiras ${MOSTRA}.` : ""}</p>
            {r.linhas.length ? <pre data-resultado className="mt-1 max-h-80 overflow-auto whitespace-pre-wrap rounded border border-slate-200 p-3 text-[13px] text-slate-800 dark:border-white/10 dark:text-white/80">{r.linhas.slice(0, MOSTRA).join("\n")}</pre> : null}
            {r.linhas.length ? <button type="button" className={`${bt} mt-2`} onClick={() => void copiar()}>Copiar o resultado</button> : null}
          </>) : null}
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">A busca é por texto exato, sem diferença de maiúscula. Estes passos só mexem em texto: não chamam as ferramentas do agente nem rodam em paralelo.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
