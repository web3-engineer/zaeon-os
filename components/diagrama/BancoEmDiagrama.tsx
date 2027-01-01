"use client";
/** Banco de dados em diagrama (lib/diagrama/bancoEmDiagrama): comandos de criação de tabela viram um desenho das tabelas e das ligações. Fechado por padrão. */
import { useState } from "react";
import { lerSql, paraMermaid, paraSvg, resumoDoBanco, type Banco } from "@/lib/diagrama/bancoEmDiagrama";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 disabled:opacity-50 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
export default function BancoEmDiagrama() {
  const [sql, setSql] = useState(""), [b, setB] = useState<Banco>({ tabelas: [], relacoes: [] }), [avisos, setAvisos] = useState<string[]>([]), [recado, setRecado] = useState("");
  const desenhar = () => { const r = lerSql(sql); setB(r.banco); setAvisos(r.avisos); setRecado(r.banco.tabelas.length ? "" : "Não achei nenhuma criação de tabela neste texto."); };
  const copiar = async () => { try { await navigator.clipboard.writeText(paraMermaid(b)); setRecado("Copiado em Mermaid."); } catch { setRecado("Não consegui copiar agora."); } };
  const baixar = () => { const u = URL.createObjectURL(new Blob([paraSvg(b)], { type: "image/svg+xml" })); const x = document.createElement("a"); x.href = u; x.download = "banco.svg"; x.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  return (
    <details data-banco-em-diagrama>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Banco de dados em diagrama</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole os comandos que criam as tabelas e veja o desenho: cada tabela com suas colunas e uma seta para cada chave estrangeira. O texto é só lido aqui, nada é executado.</p>
      <label className={`${rot} mt-3 max-w-4xl`}>Comandos SQL de criação de tabela<textarea value={sql} onChange={(e) => setSql(e.target.value)} rows={8} spellCheck={false} className={`${campo} font-mono text-[13px]`} /></label>
      <div className="mt-2 flex max-w-4xl flex-wrap gap-2">
        <button type="button" className={bt} disabled={!sql.trim()} onClick={desenhar}>Desenhar</button>
        <button type="button" className={bt} disabled={!b.tabelas.length} onClick={() => void copiar()}>Copiar em Mermaid</button>
        <button type="button" className={bt} disabled={!b.tabelas.length} onClick={baixar}>Baixar em SVG</button>
      </div>
      <p role="status" className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{resumoDoBanco(b)}</p>
      {avisos.length ? <ul data-avisos className="mt-2 max-w-4xl list-disc space-y-1 pl-5 text-[13px] text-amber-700 dark:text-amber-300">{avisos.map((x) => <li key={x}>{x}</li>)}</ul> : null}
      {b.tabelas.length ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <div className="mt-2 max-w-4xl overflow-auto rounded border border-slate-300 bg-white dark:border-white/15"><img data-desenho alt={`Diagrama do banco: ${resumoDoBanco(b)}`} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(paraSvg(b))}`} /></div>
          <ul data-ligacoes className="mt-2 max-w-4xl list-disc pl-5 text-[13px] text-slate-600 dark:text-white/60">{b.relacoes.map((r) => <li key={`${r.de}.${r.coluna}>${r.para}`}>{r.de}.{r.coluna} aponta para {r.para}</li>)}</ul>
        </>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
