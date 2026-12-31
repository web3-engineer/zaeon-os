"use client";
/** Revisão de segurança de um trecho de código (lib/codigo/revisaoDeSeguranca). Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { NOME_DA_CATEGORIA, NOME_DA_GRAVIDADE, resumoDaRevisao, revisaoEmTexto, revisarSeguranca, type Gravidade } from "@/lib/codigo/revisaoDeSeguranca";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const COR: Record<Gravidade, string> = { alta: "text-rose-700 dark:text-rose-300", media: "text-amber-700 dark:text-amber-300", baixa: "text-slate-600 dark:text-white/60" };
export default function RevisaoDeSeguranca() {
  const [codigo, setCodigo] = useState(""), [recado, setRecado] = useState("");
  const linhas = useMemo(() => (codigo.trim() ? codigo.split(/\r?\n/).length : 0), [codigo]), achados = useMemo(() => (codigo.trim() ? revisarSeguranca(codigo) : []), [codigo]);
  const copiar = async () => { try { await navigator.clipboard.writeText(revisaoEmTexto(achados, linhas)); setRecado("Revisão copiada."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-revisao-de-seguranca>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Revisão de segurança do seu código</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole um trecho em JavaScript, TypeScript, Python ou PHP. A leitura aponta as falhas mais comuns, com a linha, a categoria do OWASP Top 10 e como consertar.</p>
      <label className="mt-3 flex max-w-4xl flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Código<textarea value={codigo} onChange={(e) => setCodigo(e.target.value)} rows={8} spellCheck={false} className={`${campo} font-mono text-[13px]`} /></label>
      {linhas ? (
        <div className="mt-3 max-w-4xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{resumoDaRevisao(achados, linhas)}</p>
          {achados.length ? (
            <>
              <ol data-achados className="mt-2 space-y-3">
                {achados.slice(0, 60).map((a, i) => (
                  <li key={`${a.linha}-${a.regra}-${i}`} data-gravidade={a.gravidade}>
                    <p><span className={`font-semibold ${COR[a.gravidade]}`}>{NOME_DA_GRAVIDADE[a.gravidade]}</span>, linha {a.linha}. {a.texto} <span className="text-[13px] text-slate-600 dark:text-white/60">{NOME_DA_CATEGORIA[a.categoria]}</span></p>
                    <pre className="mt-1 overflow-x-auto rounded bg-slate-100 px-2 py-1 font-mono text-[12px] text-slate-900 dark:bg-white/[0.06] dark:text-white">{a.trecho}</pre>
                    <p className="mt-1 text-[13px]">Conserto: {a.conserto}</p>
                  </li>
                ))}
              </ol>
              {achados.length > 60 ? <p className="mt-2 text-[13px]">Mostrando os 60 primeiros de {achados.length}; a cópia leva todos.</p> : null}
              <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar a revisão</button>
            </>
          ) : null}
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">É triagem por padrão de texto, linha por linha: não executa o código nem segue o dado de uma função para outra. Pode deixar passar falha de verdade e apontar coisa que está certa. O código não sai do seu navegador.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
