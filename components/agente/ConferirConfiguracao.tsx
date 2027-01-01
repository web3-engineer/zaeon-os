"use client";
/** Conferência de configuração: o modelo (.env.example) e os NOMES do que a pessoa definiu são comparados
 *  (lib/agent/conferirConfiguracao). Valor colado por engano é descartado antes de entrar no estado da tela.
 *  Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { conferenciaEmTexto, conferirConfiguracao, lerModelo, soNomes } from "@/lib/agent/conferirConfiguracao";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function ConferirConfiguracao() {
  const [modelo, setModelo] = useState(""), [nomes, setNomes] = useState(""), [aviso, setAviso] = useState(""), [recado, setRecado] = useState("");
  const mudaNomes = (v: string) => { const r = soNomes(v); if (r.tinhaValores) { setNomes(r.nomes.join("\n")); setAviso("Veio valor junto. Fiquei só com os nomes e descartei o resto; nada foi guardado nem enviado."); } else { setNomes(v); setAviso(""); } };
  const vars = useMemo(() => (modelo.trim() ? lerModelo(modelo) : []), [modelo]), lidos = useMemo(() => soNomes(nomes).nomes, [nomes]), obrig = vars.filter((v) => v.obrigatoria).length, c = useMemo(() => (vars.length && lidos.length ? conferirConfiguracao(vars, lidos) : null), [vars, lidos]);
  const copiar = async () => { if (!c) return; try { await navigator.clipboard.writeText(conferenciaEmTexto(c, vars.length)); setRecado("Conferência copiada."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-conferir-configuracao>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Conferir a configuração de uma instalação</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para quem está instalando um projeto e quer saber o que falta configurar. Cole o modelo de configuração do projeto e os nomes das variáveis que você já definiu. Só os nomes: os valores não são necessários e não devem ser colados.</p>
      <label className={`${rot} mt-3`}>Modelo do projeto (o arquivo .env.example)
        <textarea value={modelo} onChange={(e) => setModelo(e.target.value)} rows={4} spellCheck={false} className={`${campo} w-full max-w-2xl font-mono`} />
      </label>
      {modelo.trim() ? <p data-modelo className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{vars.length ? `Li ${vars.length} ${vars.length === 1 ? "variável" : "variáveis"} no modelo; ${obrig === 1 ? "1 marcada como obrigatória" : `${obrig} marcadas como obrigatórias`}.` : "Não achei nenhuma variável no modelo."}</p> : null}
      <label className={`${rot} mt-2`}>Nomes que você já definiu, um por linha
        <textarea value={nomes} onChange={(e) => mudaNomes(e.target.value)} rows={4} spellCheck={false} autoComplete="off" className={`${campo} w-full max-w-2xl font-mono`} />
      </label>
      <p className="mt-1 max-w-2xl text-[13px] text-slate-600 dark:text-white/60">Para tirar só os nomes do seu arquivo: <code>cut -d= -f1 .env</code></p>
      {aviso ? <p role="alert" className="mt-1 max-w-2xl text-sm text-amber-700 dark:text-amber-300">{aviso}</p> : null}
      {c ? (
        <div className="mt-3 max-w-2xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{c.definidas} de {vars.length} variáveis do modelo estão definidas. {c.faltamObrigatorias.length ? `${c.faltamObrigatorias.length === 1 ? "Falta 1 obrigatória" : `Faltam ${c.faltamObrigatorias.length} obrigatórias`}.` : "Nenhuma obrigatória faltando."}</p>
          {c.faltamObrigatorias.length ? <ul data-obrigatorias className="mt-2 list-disc pl-5 text-rose-700 dark:text-rose-300">{c.faltamObrigatorias.map((v) => <li key={v.nome}><code>{v.nome}</code> ({v.secao}){v.nota ? `: ${v.nota}` : ""}</li>)}</ul> : null}
          {c.desconhecidas.length ? <div data-desconhecidas className="mt-2"><p className="text-[13px]">Não estão no modelo:</p><ul className="list-disc pl-5 text-amber-700 dark:text-amber-300">{c.desconhecidas.map((d) => <li key={d.nome}><code>{d.nome}</code>{d.parecida ? ` (seria ${d.parecida}?)` : ""}</li>)}</ul></div> : null}
          {c.faltamOpcionais.length ? <details className="mt-2" data-opcionais><summary className="w-fit cursor-pointer select-none rounded text-[13px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Opcionais ainda sem valor ({c.faltamOpcionais.reduce((n, s) => n + s.nomes.length, 0)})</summary><ul className="mt-1 list-disc pl-5 text-[13px]">{c.faltamOpcionais.map((s) => <li key={s.secao}>{s.secao}: {s.nomes.join(", ")}</li>)}</ul></details> : null}
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar a conferência</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Obrigatória é o que o próprio modelo marca assim nos comentários. Confiro se o nome existe, não se o valor está certo. Não é um assistente que pergunta e grava a configuração.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
