"use client";
/** Seleção de repositórios: a pessoa diz o assunto, roda a busca do `gh` no terminal dela e cola a saída; a tela ordena por
 *  manutenção, uso, completude e relevância e diz o que sai e por quê (lib/scholar/selecaoDeRepositorios). Nada é buscado
 *  daqui nem enviado. Fechado por padrão. */
import { useDeferredValue, useMemo, useState } from "react";
import { comando, haQuanto, selecaoEmMarkdown, selecionar } from "@/lib/scholar/selecaoDeRepositorios";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function SelecaoDeRepositorios() {
  const [assunto, setAssunto] = useState(""), [lista, setLista] = useState(""), [exigir, setExigir] = useState(false), [recado, setRecado] = useState(""), d = useDeferredValue(lista);
  const cmd = comando(assunto), s = useMemo(() => (d.trim() ? selecionar(d, { assunto, exigirLicenca: exigir }) : null), [d, assunto, exigir]);
  const copiar = async (o: string, ok: string) => { try { await navigator.clipboard.writeText(o); setRecado(ok); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  const baixar = () => { if (!s) return; const u = URL.createObjectURL(new Blob([selecaoEmMarkdown(s)], { type: "text/markdown;charset=utf-8" })), a = document.createElement("a"); a.href = u; a.download = nomeDoArquivo("selecao-de-repositorios", "md"); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  return (
    <details data-selecao-de-repositorios>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Seleção de repositórios e conjuntos de dados</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para escolher código, dados ou linha de base de uma pesquisa. Diga o assunto, rode a busca no seu terminal e cole a saída. Eu ordeno os candidatos e digo quais saem.</p>
      <label className={`${rot} mt-3 max-w-xl`}>Assunto, em poucas palavras<input value={assunto} onChange={(e) => setAssunto(e.target.value)} maxLength={120} className={campo} /></label>
      {assunto.trim() ? <div className="mt-2 max-w-3xl"><pre data-comando className="overflow-auto whitespace-pre-wrap rounded border border-slate-200 p-2 text-[13px] text-slate-800 dark:border-white/10 dark:text-white/80">{cmd}</pre><button type="button" className={`${bt} mt-2`} onClick={() => void copiar(cmd, "Comando copiado.")}>Copiar o comando</button></div> : null}
      <label className={`${rot} mt-3`}>Saída da busca
        <textarea value={lista} onChange={(e) => setLista(e.target.value)} rows={6} spellCheck={false} className={`${campo} w-full max-w-3xl font-mono`} />
      </label>
      <label className="mt-2 flex w-fit items-center gap-2 text-sm text-slate-700 dark:text-white/75"><input type="checkbox" checked={exigir} onChange={(e) => setExigir(e.target.checked)} />Só o que declara licença</label>
      {s && !s.lidos ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">Não reconheci nenhum repositório. Cole a saída inteira do comando, que começa com um colchete.</p> : null}
      {s && s.lidos ? (
        <div className="mt-3 max-w-3xl text-sm text-slate-700 dark:text-white/75">
          <p role="status">Li {s.lidos} {s.lidos === 1 ? "resultado" : "resultados"}: {s.ficam.length} {s.ficam.length === 1 ? "fica" : "ficam"}, {s.saem.length} {s.saem.length === 1 ? "sai" : "saem"}.{s.termos.length ? "" : " Sem assunto, a nota de relevância fica em zero."}{s.cortado ? " A lista é longa; li só o começo." : ""}</p>
          {s.ficam.length ? <ol data-ficam className="mt-2 flex list-decimal flex-col gap-2 pl-5">{s.ficam.map((r) => (
            <li key={r.nome} data-repo={r.nome}><span className="font-semibold text-slate-900 dark:text-white">{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer" className="underline">{r.nome}</a> : r.nome}</span>, {r.total} de 100. Manutenção {r.notas.manutencao} de 30 (último envio {haQuanto(r.diasParado)}), uso {r.notas.uso} de 25 ({r.estrelas} {r.estrelas === 1 ? "estrela" : "estrelas"}), completude {r.notas.completude} de 20, relevância {r.notas.relevancia} de 25.{r.descricao ? <span className="block text-slate-600 dark:text-white/60">{r.descricao}</span> : null}
              {r.avisos.length ? <ul className="list-disc pl-5 text-[13px] text-amber-700 dark:text-amber-300">{r.avisos.map((a) => <li key={a}>{a}</li>)}</ul> : null}</li>
          ))}</ol> : null}
          {s.saem.length ? <section data-saem className="mt-3"><h3 className="font-semibold text-slate-900 dark:text-white">Saem</h3><ul className="mt-1 list-disc pl-5">{s.saem.map((x) => <li key={x.repo.nome}>{x.repo.nome}: {x.motivo}</li>)}</ul></section> : null}
          <div className="mt-3 flex flex-wrap gap-2"><button type="button" className={bt} onClick={() => void copiar(selecaoEmMarkdown(s), "Seleção copiada.")}>Copiar a seleção</button><button type="button" className={bt} onClick={baixar}>Baixar em Markdown</button></div>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">As notas vêm só dos números da busca. Nenhum repositório foi aberto nem rodado, e a licença de cada um precisa ser lida antes de reaproveitar qualquer coisa.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
