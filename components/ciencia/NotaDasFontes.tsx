"use client";
/** Nota das fontes de um texto (lib/scholar/notaDasFontes). Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { NOME_DO_TIPO, fontesEmMarkdown, notaDasFontes, resumoDasFontes } from "@/lib/scholar/notaDasFontes";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function NotaDasFontes() {
  const [lista, setLista] = useState(""), [texto, setTexto] = useState(""), [recado, setRecado] = useState("");
  const r = useMemo(() => (lista.trim() ? notaDasFontes(texto, lista) : null), [texto, lista]);
  const ordenadas = r ? [...r.fontes].sort((a, b) => a.nota - b.nota || a.n - b.n) : [];
  const copiar = async () => { if (!r) return; try { await navigator.clipboard.writeText(fontesEmMarkdown(r)); setRecado("Tabela copiada."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-nota-das-fontes>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Que nota têm as fontes do texto?</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole a lista de referências, uma por linha. Cada fonte ganha uma nota de 0 a 10: o tipo (até 5), sinais de autoridade (até 3) e quanto o texto se apoia nela (até 2). Colar o texto é opcional; com ele, as chamadas [1], [2, 3] e [2-4] são contadas.</p>
      <div className="mt-3 grid max-w-4xl gap-3 md:grid-cols-2">
        <label className={rot}>Lista de referências<textarea value={lista} onChange={(e) => setLista(e.target.value)} rows={6} className={campo} /></label>
        <label className={rot}>Texto que cita as fontes (opcional)<textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} className={campo} /></label>
      </div>
      {r ? (
        <div className="mt-3 max-w-4xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{resumoDasFontes(r)}</p>
          {r.fracasMuitoUsadas.length ? <p role="alert" className="mt-1 text-amber-700 dark:text-amber-300">Olhe primeiro: {r.fracasMuitoUsadas.map((n) => `[${n}]`).join(", ")} {r.fracasMuitoUsadas.length === 1 ? "é fonte fraca citada" : "são fontes fracas citadas"} três vezes ou mais.</p> : null}
          {r.semFonte.length ? <p data-sem-fonte className="mt-1 text-rose-700 dark:text-rose-300">Chamadas sem fonte na lista: {r.semFonte.map((n) => `[${n}]`).join(", ")}.</p> : null}
          <div className="mt-2 overflow-x-auto"><table className="w-full border-collapse text-left text-[13px]">
            <thead><tr className="border-b border-slate-300 dark:border-white/15"><th className="py-1 pr-3">Nº</th><th className="py-1 pr-3">Nota</th><th className="py-1 pr-3">Tipo</th><th className="py-1 pr-3">Citada</th><th className="py-1 pr-3">Sinais</th><th className="py-1">Fonte</th></tr></thead>
            <tbody>{ordenadas.map((f) => (
              <tr key={f.n} data-fonte={f.n} className="border-b border-slate-200 align-top dark:border-white/10"><td className="py-1 pr-3">{f.n}</td><td className="py-1 pr-3 font-semibold text-slate-900 dark:text-white" title={`tipo ${f.partes.tipo} + autoridade ${f.partes.autoridade} + uso no texto ${f.partes.centralidade}`}>{f.nota}</td><td className="py-1 pr-3">{NOME_DO_TIPO[f.tipo]}</td><td className="py-1 pr-3">{f.citacoes}×</td><td className="py-1 pr-3">{f.sinais.join(", ") || "nenhum"}</td><td className="py-1">{f.texto.length > 140 ? `${f.texto.slice(0, 140)}…` : f.texto}</td></tr>
            ))}</tbody>
          </table></div>
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar a tabela</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">A nota lê o formato da referência, sem consultar base nenhuma: não sabe o prestígio do periódico, nem se o artigo foi corrigido ou retratado, e um site pode ser melhor que a nota dele. Citações no estilo autor e ano, como (Silva, 2021), não são contadas.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
