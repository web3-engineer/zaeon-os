"use client";
/** Caderno da pesquisa: notas marcadas por tipo viram uma base com códigos e ligações, com a lista do que ficou solto.
 *  Organizado no aparelho (lib/docs/cadernoDaPesquisa); nada é enviado. Fechado por padrão. */
import { useDeferredValue, useMemo, useState } from "react";
import { MARCA, NOME_TIPO, TIPOS, cadernoEmJson, cadernoEmMarkdown, lerCaderno, type Caderno } from "@/lib/docs/cadernoDaPesquisa";
import { eAgora, eSeCair, porQue, rotulo } from "@/lib/docs/perguntarAoCaderno";
import { pacoteDaPesquisaZip } from "@/lib/docs/pacoteDaPesquisa";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";

const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const EXEMPLO = "Pergunta: O catalisador X aumenta o rendimento?\nLeitura: Silva (2021) relata ganho de 12% a 60 °C.\nDecisão: Testar a 60 °C, por causa de L1.\nExperimento: Três corridas a 60 °C, com e sem X.\nAchado: O rendimento subiu 9% (E1); responde P1.\nRevisão: Falta controle de umidade em E1.\nAchado: A cor muda com o tempo.";
const baixar = (conteudo: string, tipo: string, ext: string) => { const u = URL.createObjectURL(new Blob([conteudo], { type: tipo })), a = document.createElement("a"); a.href = u; a.download = nomeDoArquivo("caderno-da-pesquisa", ext); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };

/** três perguntas respondidas só pelas ligações do caderno; fechado até a pessoa abrir */
function Perguntar({ c }: { c: Caderno }) {
  const [id, setId] = useState(""), escolhida = c.notas.some((n) => n.id === id) ? id : "", pq = escolhida ? porQue(c, escolhida) : null, cai = escolhida ? eSeCair(c, escolhida) : null, agora = eAgora(c);
  return (
    <details className="mt-3" data-perguntar>
      <summary className="w-fit cursor-pointer select-none rounded font-semibold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Perguntar ao caderno</summary>
      <section className="mt-2" data-e-agora><h4 className="font-semibold text-slate-900 dark:text-white">O que fazer agora</h4>
        {agora.length ? <ol className="mt-1 list-decimal pl-5">{agora.map((p) => <li key={p.id}>{p.fazer}{p.destrava ? ` ${p.destrava === 1 ? "1 nota depende" : `${p.destrava} notas dependem`} dela.` : ""}</li>)}</ol> : <p className="mt-1">Nada pendente nas ligações do caderno.</p>}
      </section>
      <label className="mt-3 flex w-fit flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Escolha uma nota
        <select value={escolhida} onChange={(e) => setId(e.target.value)} className={campo}><option value="">(nenhuma)</option>{c.notas.map((n) => <option key={n.id} value={n.id}>{n.id}: {n.texto.slice(0, 60) || "(vazia)"}</option>)}</select>
      </label>
      {pq && cai ? (
        <div className="mt-2 flex flex-col gap-2">
          <section data-por-que><h4 className="font-semibold text-slate-900 dark:text-white">Por que {escolhida}?</h4><p>{pq.frase}</p>
            {pq.apoios.length ? <ul className="mt-1 list-disc pl-5">{pq.apoios.map((p) => <li key={p.id}>{rotulo(p)}{p.distancia > 1 ? `, a ${p.distancia} passos` : ""}: {p.texto || "(vazia)"}</li>)}</ul> : null}
          </section>
          <section data-e-se-cair><h4 className="font-semibold text-slate-900 dark:text-white">E se {escolhida} cair?</h4><p>{cai.frase}</p></section>
        </div>
      ) : null}
      <p className="mt-2 max-w-2xl text-[13px] text-slate-600 dark:text-white/60">As respostas vêm só das ligações que você escreveu. Elas não dizem se a evidência é boa nem se a conclusão está certa.</p>
    </details>
  );
}

export default function CadernoDaPesquisa() {
  const [texto, setTexto] = useState(""), [titulo, setTitulo] = useState(""), d = useDeferredValue(texto);
  const c = useMemo(() => (d.trim() ? lerCaderno(d) : null), [d]);
  const [recado, setRecado] = useState("");
  const baixarPacote = async () => {
    if (!c) return;
    try { const z = await pacoteDaPesquisaZip(c, { titulo }); if (!z) return; const u = URL.createObjectURL(z), el = document.createElement("a"); el.href = u; el.download = nomeDoArquivo("pacote-da-pesquisa", "zip"); el.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); setRecado("Pacote baixado."); }
    catch { setRecado("Não consegui montar o pacote. Baixe em Markdown ou em JSON."); }
  };
  return (
    <details data-caderno-da-pesquisa>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Caderno da pesquisa</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Escreva uma nota por linha, começando pelo tipo: {TIPOS.map((t) => `${MARCA[t]}:`).join(" ")} Cada nota ganha um código (P1, E2…). Cite os códigos no texto para ligar as notas; eu mostro o que ficou solto.</p>
      <label className="mt-3 flex max-w-3xl flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Suas notas
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={8} spellCheck={false} className={`${campo} font-mono`} />
      </label>
      {!texto.trim() ? <button type="button" className={`${bt} mt-2`} onClick={() => setTexto(EXEMPLO)}>Usar notas de exemplo</button> : null}
      {c && !c.notas.length ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">Não encontrei nenhuma nota marcada. Comece cada linha pelo tipo, como em “Pergunta: …” ou “Achado: …”.</p> : null}
      {c && c.notas.length ? (
        <div className="mt-3 max-w-3xl text-sm text-slate-700 dark:text-white/75">
          <p role="status">{c.notas.length} {c.notas.length === 1 ? "nota" : "notas"}: {TIPOS.filter((t) => c.contagem[t]).map((t) => `${c.contagem[t]} ${(c.contagem[t] === 1 ? MARCA[t] : NOME_TIPO[t]).toLowerCase()}`).join(", ")}.{c.ignoradas ? ` ${c.ignoradas} ${c.ignoradas === 1 ? "linha sem tipo ficou" : "linhas sem tipo ficaram"} de fora.` : ""}{c.cortado ? " O texto é longo; li só o começo." : ""}</p>
          {TIPOS.filter((t) => c.contagem[t]).map((t) => (
            <section key={t} className="mt-3"><h3 className="font-semibold text-slate-900 dark:text-white">{NOME_TIPO[t]}</h3>
              <ul className="mt-1 flex flex-col gap-1">{c.notas.filter((n) => n.tipo === t).map((n) => (
                <li key={n.id} data-nota={n.id}><span className="font-mono font-semibold text-slate-900 dark:text-white">{n.id}</span> {n.texto || "(vazia)"}{n.cita.length ? <span className="text-slate-500 dark:text-white/50"> · liga a {n.cita.join(", ")}</span> : null}{n.citadaPor.length ? <span className="text-slate-500 dark:text-white/50"> · citada por {n.citadaPor.join(", ")}</span> : null}</li>
              ))}</ul>
            </section>
          ))}
          <section className="mt-3" data-soltos><h3 className="font-semibold text-slate-900 dark:text-white">O que ficou solto ({c.avisos.length})</h3>
            {c.avisos.length ? <ul className="mt-1 list-disc pl-5">{c.avisos.map((a) => <li key={`${a.linha}:${a.texto}`}>{a.texto}</li>)}</ul> : <p className="mt-1">Nada: cada achado tem evidência, cada pergunta tem resposta e cada decisão tem motivo.</p>}
          </section>
          <Perguntar c={c} />
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Título (opcional)<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} className={campo} /></label>
            <button type="button" className={bt} onClick={() => baixar(cadernoEmMarkdown(c, { titulo }), "text/markdown;charset=utf-8", "md")}>Baixar em Markdown</button>
            <button type="button" className={bt} onClick={() => baixar(cadernoEmJson(c), "application/json", "json")}>Baixar em JSON</button>
            <button type="button" className={bt} onClick={() => void baixarPacote()}>Baixar o pacote (ZIP)</button>
          </div>
          <p className="mt-2 max-w-2xl text-[13px] text-slate-600 dark:text-white/60">O pacote é uma pasta para entregar a outra pessoa ou a outro agente: uma página por achado com a evidência ligada, uma por experimento, a trilha das notas e um arquivo JSON com tudo.</p>
          <p aria-live="polite" data-recado-pacote className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
        </div>
      ) : null}
    </details>
  );
}
