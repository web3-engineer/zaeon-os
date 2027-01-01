"use client";
/** Varredura de segurança da configuração de um agente: cola as instruções, os ajustes e os servidores MCP e vê a nota
 *  e os achados. Tudo é lido no aparelho (lib/agent/varreduraDeConfig); nada é enviado. Fechada por padrão. */
import { useDeferredValue, useMemo, useState } from "react";
import { NOME_GRAVIDADE, NOME_PARTE, relatorioDaVarredura, varrerConfig, type Gravidade, type Parte } from "@/lib/agent/varreduraDeConfig";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";

const caixa = "w-full rounded border border-slate-300 bg-transparent px-2 py-1 font-mono text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const COR: Record<Gravidade, string> = { alta: "text-red-700 dark:text-red-300", media: "text-amber-700 dark:text-amber-300", baixa: "text-slate-600 dark:text-white/60" };
const CAMPOS: [Parte, string][] = [["instrucoes", "Instruções do agente (prompt, CLAUDE.md, AGENTS.md)"], ["ajustes", "Ajustes (settings.json: permissões e ganchos)"], ["mcp", "Servidores MCP (.mcp.json)"]];

export default function VarreduraDeConfig() {
  const [e, setE] = useState<Record<Parte, string>>({ instrucoes: "", ajustes: "", mcp: "" }), d = useDeferredValue(e);
  const v = useMemo(() => (Object.values(d).some((t) => t.trim()) ? varrerConfig(d) : null), [d]);
  const baixar = () => { if (!v) return; const u = URL.createObjectURL(new Blob([relatorioDaVarredura(v)], { type: "text/markdown;charset=utf-8" })), a = document.createElement("a"); a.href = u; a.download = nomeDoArquivo("varredura-do-agente", "md"); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  return (
    <details data-varredura-de-config>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Varredura de segurança da configuração de um agente</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole o que tiver: as instruções, o arquivo de ajustes e a lista de servidores MCP. A leitura é feita aqui no aparelho; se houver uma chave no texto, ela não sai daqui e não é repetida na tela.</p>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {CAMPOS.map(([p, rotulo]) => (<label key={p} className={rot}>{rotulo}<textarea value={e[p]} onChange={(ev) => setE((x) => ({ ...x, [p]: ev.target.value }))} rows={9} spellCheck={false} autoComplete="off" className={caixa} /></label>))}
      </div>
      {v ? (
        <div className="mt-3 text-sm">
          <p role="status" className={v.passa ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}><strong>Nota {v.letra}</strong> ({v.nota} de 100). {v.passa ? (v.achados.length ? "Passa: nenhum achado grave." : "Nenhum dos padrões perigosos conhecidos apareceu.") : "Não passa: há achado grave."}</p>
          {v.achados.length ? (
            <ul data-achados className="mt-2 flex flex-col gap-2">
              {v.achados.map((a, i) => (
                <li key={i} className="text-slate-700 dark:text-white/75">
                  <span className={`font-semibold ${COR[a.gravidade]}`}>{NOME_GRAVIDADE[a.gravidade]}</span> <span className="font-mono text-[12px] text-slate-500 dark:text-white/50">{NOME_PARTE[a.parte]}, linha {a.linha}</span>
                  <div>{a.texto}</div><div className="text-[13px] text-slate-600 dark:text-white/60">O que fazer: {a.conserto}</div>
                </li>
              ))}
            </ul>
          ) : null}
          <button type="button" onClick={baixar} className="mt-3 rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Baixar o relatório</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">A varredura procura padrões conhecidos. Não achar nada não prova que a configuração é segura.</p>
        </div>
      ) : null}
    </details>
  );
}
