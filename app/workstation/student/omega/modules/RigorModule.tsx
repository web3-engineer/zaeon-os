"use client";
/**
 * RIGOR — o quanto dá para confiar neste resultado, calculado do que a pesquisa já tem (lib/scholar/rigor): quantas
 * fontes são de fato independentes, o que foi retratado, os sinais de cada veículo e a matriz de cobertura
 * (cada afirmação × as fontes que a sustentam). Nada aqui chama modelo nem rede.
 */
import { useMemo, useState } from "react";
import { NOME_SINAL, rigorDaPesquisa } from "@/lib/scholar/rigor";
import { buscarAfirmacoes, conflitos, fichasDasFontes, indiceDeAfirmacoes, manifestoDaPesquisa, somaDe, textoParaSoma } from "@/lib/scholar/rigor-indice";
import { contar, lerCaminho, type No } from "@/lib/scholar/caminho";
import type { EvidenceRecord, Paper } from "@/lib/scholar/types";
import RegistroRecebido from "./RegistroRecebido";

const curto = (p?: Paper) => (p ? `${p.authors[0]?.split(",")[0]?.split(" ").pop() ?? "Sem autor"}${p.authors.length > 1 ? " et al." : ""}${p.year ? `, ${p.year}` : ""}` : "fonte");
const CARTAO = "rounded-2xl border border-black/[0.06] dark:border-white/10 bg-white/60 dark:bg-white/[0.04] p-4";
const ROTULO = "text-xs text-slate-500 dark:text-white/50";

const MARCA: Record<No["estado"], [string, string]> = { seguiu: ["Seguiu", "bg-emerald-500"], parcial: ["Seguiu em parte", "bg-amber-500"], beco: ["Beco", "bg-rose-500"] };
function Ramo({ no }: { no: No }) {
  const [nome, cor] = MARCA[no.estado];
  return (
    <li className="leading-relaxed">
      <span className="flex items-start gap-2"><span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${cor}`} /><span>{no.titulo} <span className={ROTULO}>({nome})</span>{no.detalhe ? <span className={`block ${ROTULO}`}>{no.detalhe}</span> : null}</span></span>
      {no.filhos?.length ? <ul className="mt-2 ml-[3px] space-y-2 border-l border-black/10 dark:border-white/15 pl-4">{no.filhos.map((f, i) => <Ramo key={i} no={f} />)}</ul> : null}
    </li>
  );
}
const CAMPO = "w-full rounded-xl border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/[0.06] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const BOTAO = "rounded-xl border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/[0.08] px-4 py-2 text-sm font-medium text-slate-900 dark:text-white hover:bg-white dark:hover:bg-white/[0.14] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 disabled:opacity-50";

export default function RigorModule({ references, evidence, pergunta = "", caminho }: { references: Paper[]; evidence: EvidenceRecord[]; pergunta?: string; caminho?: unknown }) {
  const trilha = useMemo(() => lerCaminho(caminho), [caminho]);
  const [busca, setBusca] = useState("");
  const [soma, setSoma] = useState("");
  const indice = useMemo(() => indiceDeAfirmacoes(references, evidence), [references, evidence]);
  const provasDe = useMemo(() => new Map(indice.map((a) => [a.texto, a.provas])), [indice]);
  const achadas = useMemo(() => new Set(buscarAfirmacoes(indice, busca).map((a) => a.texto)), [indice, busca]);
  const brigas = useMemo(() => conflitos(references, evidence), [references, evidence]);
  const fichas = useMemo(() => fichasDasFontes(references, evidence), [references, evidence]);
  const baixar = async () => {
    const m = manifestoDaPesquisa({ pergunta, references, evidence }, new Date().toISOString());
    const s = await somaDe(textoParaSoma(m));
    setSoma(s);
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...m, soma: s }, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "registro-da-pesquisa.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const r = useMemo(() => rigorDaPesquisa(references, evidence), [references, evidence]);
  const por = useMemo(() => new Map(references.map((p) => [p.id, p])), [references]);
  if (!references.length) return <p className="text-sm text-slate-500 dark:text-white/50">Esta pesquisa ainda não tem fontes para avaliar.</p>;
  const comSinal = Object.entries(r.sinais);
  return (
    <div className="space-y-4 text-sm text-slate-700 dark:text-white/80">
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ["Fontes independentes", `${r.independentes} de ${r.fontes}`],
          ["Afirmações conferidas no texto", `${r.resumo.conferidas} de ${r.resumo.afirmacoes}`],
          ["Apoiadas numa origem só", String(r.resumo.deUmaFonteSo)],
          ["Fontes retratadas", String(r.retratadas.length)],
        ].map(([nome, valor]) => (
          <div key={nome} className={CARTAO}>
            <dt className={ROTULO}>{nome}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-white">{valor}</dd>
          </div>
        ))}
      </dl>

      {r.resumo.semApoio ? (
        <p role="alert" className="rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-rose-700 dark:text-rose-200">
          {r.resumo.semApoio === 1 ? "Uma afirmação ficou" : `${r.resumo.semApoio} afirmações ficaram`} sem apoio: a única fonte foi retratada. Estão no topo da lista abaixo.
        </p>
      ) : null}

      <section aria-label="Matriz de cobertura" className={CARTAO}>
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">O que cada afirmação tem por trás</h3>
        {r.cobertura.length > 3 ? (
          <label className="mt-3 block">
            <span className={ROTULO}>Procurar nas afirmações e nos trechos</span>
            <input type="search" value={busca} onChange={(ev) => setBusca(ev.target.value)} placeholder="Ex.: pressão glomérulo" className={`mt-1 ${CAMPO}`} />
          </label>
        ) : null}
        {r.cobertura.length && !achadas.size ? <p className={`mt-3 ${ROTULO}`}>Nenhuma afirmação com essas palavras. Tente menos palavras.</p> : null}
        {r.cobertura.length ? (
          <ul className="mt-3 divide-y divide-black/[0.06] dark:divide-white/10">
            {r.cobertura.filter((c) => achadas.has(c.afirmacao)).map((c) => (
              <li key={c.afirmacao} className="py-3 first:pt-0 last:pb-0">
                <p className="leading-relaxed">{c.afirmacao}</p>
                <p className={`mt-1 ${ROTULO}`}>
                  {c.semApoio ? "Sem apoio: a fonte foi retratada."
                    : `${c.independentes} ${c.independentes === 1 ? "origem independente" : "origens independentes"}${c.fontes.length > c.independentes ? ` em ${c.fontes.length} fontes` : ""}: ${c.fontes.map((f) => curto(por.get(f))).join("; ")}. ${c.conferida ? "Trecho conferido no texto." : "Trecho não conferido no texto."}`}
                </p>
                {provasDe.get(c.afirmacao)?.some((x) => x.trecho) ? (
                  <details className="mt-1">
                    <summary className={`cursor-pointer ${ROTULO} underline underline-offset-2`}>Ver os trechos</summary>
                    <ul className="mt-2 space-y-2">
                      {provasDe.get(c.afirmacao)!.filter((x) => x.trecho).map((x, i) => (
                        <li key={i} className="border-l-2 border-black/10 dark:border-white/15 pl-3">
                          <q className="leading-relaxed">{x.trecho}</q>
                          <span className={`block ${ROTULO}`}>{curto(por.get(x.paperId))}{x.onde ? `, ${x.onde}` : ""}. {x.conferida ? "Conferido no texto." : "Não conferido no texto."}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        ) : <p className={`mt-2 ${ROTULO}`}>A pesquisa não registrou afirmações com fonte.</p>}
      </section>

      {brigas.length ? (
        <section aria-label="Possíveis conflitos" className={CARTAO}>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Possíveis conflitos entre as fontes</h3>
          <ul className="mt-2 space-y-3">
            {brigas.map((k) => (
              <li key={k.a + k.b} className="leading-relaxed">
                <p>{k.a} <span className={ROTULO}>({k.fontesA.map((f) => curto(por.get(f))).join("; ")})</span></p>
                <p>{k.b} <span className={ROTULO}>({k.fontesB.map((f) => curto(por.get(f))).join("; ")})</span></p>
                <span className={`block ${ROTULO}`}>{k.motivo === "negacao" ? "Uma afirma o que a outra nega." : "Apontam em sentidos opostos."}</span>
              </li>
            ))}
          </ul>
          <p className={`mt-3 ${ROTULO}`}>Achado pelas palavras das afirmações, não por leitura. Vale conferir os trechos antes de concluir.</p>
        </section>
      ) : null}

      {r.grupos.length ? (
        <section aria-label="Fontes que contam como uma" className={CARTAO}>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Fontes que contam como uma</h3>
          <ul className="mt-2 space-y-2">
            {r.grupos.map((g) => (
              <li key={g.ids.join()} className="leading-relaxed">
                {g.ids.map((id) => curto(por.get(id))).join(" · ")}
                <span className={`block ${ROTULO}`}>{g.motivo === "mesmo_trabalho" ? "É o mesmo trabalho em mais de uma versão." : "São do mesmo grupo de autores."}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {comSinal.length ? (
        <section aria-label="Sinais das fontes" className={CARTAO}>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Sinais das fontes</h3>
          <ul className="mt-2 space-y-2">
            {comSinal.map(([id, sinais]) => (
              <li key={id} className="leading-relaxed">{por.get(id)?.title}<span className={`block ${ROTULO}`}>{sinais.map((s) => NOME_SINAL[s]).join(". ")}.</span></li>
            ))}
          </ul>
          <p className={`mt-3 ${ROTULO}`}>Isto não é uma nota do periódico: a Zaeon ainda não consulta lista de revistas predatórias nem fator de impacto.</p>
        </section>
      ) : null}

      {trilha ? (
        <details className={CARTAO}>
          <summary className="cursor-pointer text-base font-semibold text-slate-900 dark:text-white">Caminho da pesquisa <span className={`font-normal ${ROTULO}`}>({contar(trilha).becos} {contar(trilha).becos === 1 ? "beco" : "becos"})</span></summary>
          <ul className="mt-3 space-y-2">{(trilha.filhos ?? []).map((f, i) => <Ramo key={i} no={f} />)}</ul>
          <p className={`mt-3 ${ROTULO}`}>É o registro do que a pesquisa tentou, guardado quando ela terminou.</p>
        </details>
      ) : null}

      <details className={CARTAO}>
        <summary className="cursor-pointer text-base font-semibold text-slate-900 dark:text-white">Ficha de cada fonte</summary>
        <ul className="mt-3 divide-y divide-black/[0.06] dark:divide-white/10">
          {fichas.map((f) => (
            <li key={f.id} className="py-3 first:pt-0 last:pb-0">
              <p className="leading-relaxed">{f.titulo}</p>
              <p className={`mt-1 ${ROTULO}`}>
                {[f.autores, f.ano, f.veiculo].filter(Boolean).map((x) => String(x).replace(/\.+$/, "")).join(". ")}{f.autores || f.ano || f.veiculo ? ". " : ""}
                {f.citacoes == null ? "Citações não informadas" : `${f.citacoes} ${f.citacoes === 1 ? "citação" : "citações"}`}. {f.acessoAberto ? "Acesso aberto" : "Acesso fechado"}. {f.licenca ? <span data-licenca={f.licenca.codigo}>Licença {f.licenca.nome}: {f.licenca.permite}. </span> : f.acessoAberto ? "Licença não informada pelo catálogo. " : ""}{f.temTexto ? "Texto lido" : "Só o resumo"}.
                {" "}{f.sinais.includes("retratada") ? "Retratada: não conta como apoio." : f.afirmacoes ? `Sustenta ${f.afirmacoes} ${f.afirmacoes === 1 ? "afirmação" : "afirmações"}, ${f.conferidas} com trecho conferido.` : "Não sustenta nenhuma afirmação."}
              </p>
            </li>
          ))}
        </ul>
        <p className={`mt-3 ${ROTULO}`}>A licença de uso de cada obra ainda não aparece aqui.</p>
      </details>

      <section aria-label="Registro da pesquisa" className={CARTAO}>
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">Registro desta pesquisa</h3>
        <p className={`mt-1 ${ROTULO}`}>Um arquivo com as fontes, as afirmações e onde está cada prova, mais uma soma de conferência: quem refizer a pesquisa e chegar na mesma soma chegou no mesmo resultado.</p>
        <button type="button" onClick={baixar} className={`mt-3 ${BOTAO}`}>Baixar o registro</button>
        {soma ? <p className={`mt-2 break-all ${ROTULO}`} aria-live="polite">Soma: {soma}</p> : null}
        <RegistroRecebido atual={() => manifestoDaPesquisa({ pergunta, references, evidence }, "")} />
      </section>

      {r.semUso.length ? <p className={ROTULO}>{r.semUso.length} {r.semUso.length === 1 ? "fonte entrou na lista mas não sustenta" : "fontes entraram na lista mas não sustentam"} nenhuma afirmação da resposta.</p> : null}
    </div>
  );
}
