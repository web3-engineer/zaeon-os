"use client";
/** Triagem de issues: a pessoa cola a lista (o JSON do `gh issue list` ou uma por linha) e vê tipo, prioridade, o que falta
 *  e as prováveis duplicadas. Lido no aparelho (lib/agent/triagemDeIssues); nada é enviado nem muda no repositório. Fechado por padrão. */
import { useDeferredValue, useMemo, useState } from "react";
import { COMANDO, NOME_PRIORIDADE, NOME_TIPO, triagemEmMarkdown, triar, type Prioridade } from "@/lib/agent/triagemDeIssues";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";

const VARIOS = { defeito: ["defeito", "defeitos"], pedido: ["pedido de função", "pedidos de função"], pergunta: ["pergunta", "perguntas"], documentacao: ["de documentação", "de documentação"], outro: ["de outro tipo", "de outro tipo"] } as const;
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function TriagemDeIssues() {
  const [lista, setLista] = useState(""), d = useDeferredValue(lista), [recado, setRecado] = useState("");
  const t = useMemo(() => (d.trim() ? triar(d) : null), [d]);
  const copiar = async (o: string, ok: string) => { try { await navigator.clipboard.writeText(o); setRecado(ok); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  const baixar = () => { if (!t) return; const u = URL.createObjectURL(new Blob([triagemEmMarkdown(t)], { type: "text/markdown;charset=utf-8" })), a = document.createElement("a"); a.href = u; a.download = nomeDoArquivo("triagem-de-issues", "md"); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  const tipos = t ? (Object.entries(t.contagem) as [keyof typeof NOME_TIPO, number][]).filter(([, q]) => q).map(([k, q]) => `${q} ${VARIOS[k][q === 1 ? 0 : 1]}`).join(", ") : "", rep = t ? t.grupos.reduce((s, g) => s + g.duplicadas.length, 0) : 0;
  return (
    <details data-triagem-de-issues>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Triagem de issues</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Rode <code className="font-mono text-slate-900 dark:text-white">{COMANDO}</code> e cole a saída, ou cole uma issue por linha. Eu separo por prioridade, aponto o que falta em cada uma e junto as que parecem repetidas.</p>
      <button type="button" className={`${bt} mt-2`} onClick={() => void copiar(COMANDO, "Comando copiado.")}>Copiar o comando</button>
      <label className="mt-3 flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Lista de issues
        <textarea value={lista} onChange={(e) => setLista(e.target.value)} rows={7} spellCheck={false} className="w-full max-w-3xl rounded border border-slate-300 bg-transparent px-2 py-1 font-mono text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60" />
      </label>
      {t && !t.issues.length ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">Não reconheci nenhuma issue. Cole a saída do comando ou uma issue por linha, como #12 Título.</p> : null}
      {t && t.issues.length ? (
        <div className="mt-3 max-w-3xl">
          <p role="status" className="text-sm text-slate-700 dark:text-white/75">Li {t.issues.length} {t.issues.length === 1 ? "issue" : "issues"}: {tipos}.{rep ? ` ${rep} ${rep === 1 ? "parece repetida" : "parecem repetidas"}.` : ""}{t.cortado ? " A lista é longa; li só o começo." : ""}</p>
          {t.grupos.length ? <ul data-duplicadas className="mt-2 list-disc pl-5 text-sm text-slate-700 dark:text-white/75">{t.grupos.map((g) => <li key={g.principal}>#{g.principal} parece a mesma de {g.duplicadas.map((x) => `#${x}`).join(", ")}</li>)}</ul> : null}
          {(["alta", "media", "baixa"] as Prioridade[]).map((p) => { const is = t.issues.filter((i) => i.prioridade === p && !i.duplicadaDe); return is.length ? (
            <section key={p} data-prioridade={p} className="mt-4"><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Prioridade {NOME_PRIORIDADE[p].toLowerCase()}</h3>
              <ul className="mt-1 flex flex-col gap-2">{is.map((i) => <li key={i.numero} className="text-sm text-slate-700 dark:text-white/75"><span className="font-semibold text-slate-900 dark:text-white">#{i.numero} {i.titulo}</span> ({NOME_TIPO[i.tipo]}). {i.porque}{i.falta.length ? <ul className="list-disc pl-5 text-[13px] text-slate-600 dark:text-white/60">{i.falta.map((f) => <li key={f}>{f}</li>)}</ul> : null}</li>)}</ul>
            </section>) : null; })}
          <div className="mt-3 flex flex-wrap gap-2"><button type="button" className={bt} onClick={() => void copiar(triagemEmMarkdown(t), "Triagem copiada.")}>Copiar a triagem</button><button type="button" className={bt} onClick={baixar}>Baixar em Markdown</button></div>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">É leitura das palavras de cada issue. Não confere contra o código, não responde a ninguém e não muda nada no repositório.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
