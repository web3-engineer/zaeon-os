"use client";
/** Limpeza de registro: o log ou rastro colado sai sem o que a política marcada não deixa compartilhar
 *  (lib/agent/limparRegistro). Tudo acontece no aparelho. Fechado por padrão. */
import { useMemo, useState } from "react";
import { CATEGORIAS, NOME_CATEGORIA, POLITICA_PADRAO, limparRegistro, resumoDaLimpeza, type Politica } from "@/lib/agent/limparRegistro";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function LimparRegistro() {
  const [texto, setTexto] = useState(""), [politica, setPolitica] = useState<Politica>(POLITICA_PADRAO), [recado, setRecado] = useState("");
  const l = useMemo(() => (texto.trim() ? limparRegistro(texto, politica) : null), [texto, politica]);
  const copiar = async () => { if (!l) return; try { await navigator.clipboard.writeText(l.texto); setRecado("Registro limpo copiado."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-limpar-registro>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Limpar um registro antes de compartilhar</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para mandar um log ou o rastro de uma execução a outra pessoa sem levar junto chaves e dados pessoais. Cole o registro e marque o que não pode sair. Nada é enviado: a limpeza acontece aqui no aparelho.</p>
      <label className={`${rot} mt-3`}>Registro
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} spellCheck={false} className={`${campo} w-full max-w-3xl font-mono text-[13px]`} />
      </label>
      <fieldset className="mt-2 max-w-3xl"><legend className="text-[13px] text-slate-600 dark:text-white/60">O que tirar</legend>
        <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1">{CATEGORIAS.map((c) => <label key={c} className="flex items-center gap-1.5 text-sm text-slate-900 dark:text-white"><input type="checkbox" checked={politica[c]} onChange={(e) => setPolitica((p) => ({ ...p, [c]: e.target.checked }))} />{NOME_CATEGORIA[c]}</label>)}</div>
      </fieldset>
      {l ? (
        <div className="mt-3 max-w-3xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{resumoDaLimpeza(l)}{l.cortado ? " O registro é grande demais; limpei só o começo." : ""}</p>
          <pre data-registro-limpo className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-all rounded border border-slate-200 p-2 font-mono text-[12px] text-slate-900 dark:border-white/10 dark:text-white">{l.texto}</pre>
          <button type="button" className={`${bt} mt-2`} onClick={() => void copiar()}>Copiar o registro limpo</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Eu procuro formatos conhecidos. Nome de pessoa, endereço e segredo em formato que eu não conheço passam. Releia antes de enviar.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
