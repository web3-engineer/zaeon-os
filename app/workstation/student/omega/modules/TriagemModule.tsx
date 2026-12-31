"use client";
/**
 * TRIAGEM — a pessoa escolhe os critérios, vê a decisão e o motivo de cada trabalho achado, vira à mão o que
 * discordar e aprova a lista (lib/scholar/triagem). A escolha fica guardada neste aparelho, por pesquisa.
 * Nada aqui chama modelo nem rede.
 */
import { useEffect, useMemo, useState } from "react";
import { CRITERIOS_PADRAO, NOME_MOTIVO, fluxoDaTriagem, palavrasDe, registroDaTriagem, triar, type Criterios } from "@/lib/scholar/triagem";
import type { Paper } from "@/lib/scholar/types";

const CARTAO = "rounded-2xl border border-black/[0.06] dark:border-white/10 bg-white/60 dark:bg-white/[0.04] p-4";
const ROTULO = "text-xs text-slate-500 dark:text-white/50";
const CAMPO = "mt-1 w-full rounded-xl border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/[0.06] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const BOTAO = "rounded-xl border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/[0.08] px-4 py-2 text-sm font-medium text-slate-900 dark:text-white hover:bg-white dark:hover:bg-white/[0.14] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
type Guardado = { criterios: Criterios; aMao: Record<string, boolean>; aprovadaEm?: string };
const numero = (v: string) => (v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined);

export default function TriagemModule({ results, pergunta = "", chave }: { results: Paper[]; pergunta?: string; chave?: string }) {
  const [criterios, setCriterios] = useState<Criterios>(CRITERIOS_PADRAO);
  const [aMao, setAMao] = useState<Record<string, boolean>>({});
  const [aprovadaEm, setAprovadaEm] = useState<string | undefined>();
  const [soFora, setSoFora] = useState(false);
  const onde = chave ? `zaeon:triagem:${chave}` : "";
  useEffect(() => {
    if (!onde) return;
    try { const g = JSON.parse(localStorage.getItem(onde) ?? "null") as Guardado | null; if (g?.criterios) { setCriterios(g.criterios); setAMao(g.aMao ?? {}); setAprovadaEm(g.aprovadaEm); } } catch { /* guardado ilegível: começa do zero */ }
  }, [onde]);
  const guardar = (g: Guardado) => { if (onde) try { localStorage.setItem(onde, JSON.stringify(g)); } catch { /* sem espaço: segue sem guardar */ } };
  const mudar = (c: Criterios) => { setCriterios(c); setAprovadaEm(undefined); guardar({ criterios: c, aMao }); };
  const virar = (id: string, incluir: boolean) => { const n = { ...aMao, [id]: incluir }; setAMao(n); setAprovadaEm(undefined); guardar({ criterios, aMao: n }); };

  const decisoes = useMemo(() => triar(results, criterios, aMao), [results, criterios, aMao]);
  const fluxo = useMemo(() => fluxoDaTriagem(decisoes), [decisoes]);
  const por = useMemo(() => new Map(results.map((p) => [p.id, p])), [results]);
  if (!results.length) return <p className="text-sm text-slate-500 dark:text-white/50">Esta pesquisa não achou trabalhos para triar.</p>;

  const aprovar = () => {
    const quando = new Date().toISOString();
    setAprovadaEm(quando); guardar({ criterios, aMao, aprovadaEm: quando });
    const url = URL.createObjectURL(new Blob([JSON.stringify(registroDaTriagem(pergunta, results, criterios, decisoes, quando), null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "triagem-aprovada.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const caixa = (nome: string, k: "soAcessoAberto" | "semPreprint" | "semRetratadas") => (
    <label className="flex items-center gap-2"><input type="checkbox" checked={!!criterios[k]} onChange={(e) => mudar({ ...criterios, [k]: e.target.checked })} className="h-4 w-4 accent-cyan-500" /> {nome}</label>
  );

  return (
    <div className="space-y-4 text-sm text-slate-700 dark:text-white/80">
      <section aria-label="Critérios" className={CARTAO}>
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">O que entra na sua lista</h3>
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Publicado a partir de<input inputMode="numeric" placeholder="Ex.: 2015" defaultValue={criterios.anoDe ?? ""} key={`de${criterios.anoDe ?? ""}`} onBlur={(e) => mudar({ ...criterios, anoDe: numero(e.target.value) })} className={CAMPO} /></label>
          <label>Publicado até<input inputMode="numeric" placeholder="Ex.: 2026" defaultValue={criterios.anoAte ?? ""} key={`ate${criterios.anoAte ?? ""}`} onBlur={(e) => mudar({ ...criterios, anoAte: numero(e.target.value) })} className={CAMPO} /></label>
          <label>Citações, no mínimo<input inputMode="numeric" placeholder="Ex.: 10" defaultValue={criterios.minCitacoes ?? ""} key={`cit${criterios.minCitacoes ?? ""}`} onBlur={(e) => mudar({ ...criterios, minCitacoes: numero(e.target.value) })} className={CAMPO} /></label>
          <label className="col-span-2 sm:col-span-3">Precisa trazer uma destas palavras<input placeholder="Separe por vírgula. Ex.: ensaio clínico, humanos" defaultValue={(criterios.comPalavras ?? []).join(", ")} onBlur={(e) => mudar({ ...criterios, comPalavras: palavrasDe(e.target.value) })} className={CAMPO} /></label>
          <label className="col-span-2 sm:col-span-3">Não pode trazer nenhuma destas<input placeholder="Separe por vírgula. Ex.: ratos, in vitro" defaultValue={(criterios.semPalavras ?? []).join(", ")} onBlur={(e) => mudar({ ...criterios, semPalavras: palavrasDe(e.target.value) })} className={CAMPO} /></label>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
          {caixa("Só acesso aberto", "soAcessoAberto")}{caixa("Sem preprints", "semPreprint")}{caixa("Sem retratados", "semRetratadas")}
        </div>
      </section>

      <section aria-label="Conta da triagem" className={CARTAO}>
        <p aria-live="polite" className="text-base font-semibold text-slate-900 dark:text-white tabular-nums">{fluxo.incluidos} de {fluxo.achados} entram. {fluxo.excluidos} {fluxo.excluidos === 1 ? "fica" : "ficam"} de fora.</p>
        {fluxo.porMotivo.length ? <p className={`mt-1 ${ROTULO}`}>{fluxo.porMotivo.map((m) => `${NOME_MOTIVO[m.motivo]}: ${m.quantos}`).join(". ")}.</p> : null}
        {fluxo.viradosAMao ? <p className={`mt-1 ${ROTULO}`}>{fluxo.viradosAMao} {fluxo.viradosAMao === 1 ? "decisão foi mudada" : "decisões foram mudadas"} por você.</p> : null}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={aprovar} className={BOTAO}>Aprovar a lista e baixar</button>
          <label className="flex items-center gap-2"><input type="checkbox" checked={soFora} onChange={(e) => setSoFora(e.target.checked)} className="h-4 w-4 accent-cyan-500" /> Mostrar só os que ficaram de fora</label>
        </div>
        <p className={`mt-2 ${ROTULO}`} aria-live="polite">{aprovadaEm ? "Lista aprovada. Se mudar um critério ou uma decisão, aprove de novo." : "A lista ainda não foi aprovada."} A resposta da pesquisa ainda não é refeita a partir da lista aprovada.</p>
      </section>

      <ul aria-label="Decisão de cada trabalho" className="space-y-2">
        {decisoes.filter((d) => !soFora || !d.incluir).map((d) => {
          const p = por.get(d.id);
          return (
            <li key={d.id} className={`${CARTAO} flex items-start justify-between gap-3 ${d.incluir ? "" : "opacity-70"}`}>
              <div className="min-w-0">
                <p className="leading-relaxed">{p?.title}</p>
                <p className={`mt-1 ${ROTULO}`}>
                  {[p?.year, p?.venue].filter(Boolean).join(". ")}{p?.year || p?.venue ? ". " : ""}
                  {d.incluir ? (d.aMao ? `Entra porque você quis, apesar de: ${d.motivos.map((m) => NOME_MOTIVO[m]).join("; ")}.` : "Entra.") : d.aMao ? "Fica de fora porque você quis." : `Fica de fora: ${d.motivos.map((m) => NOME_MOTIVO[m]).join("; ")}.`}
                </p>
              </div>
              <button type="button" onClick={() => virar(d.id, !d.incluir)} className={`${BOTAO} shrink-0 !px-3 !py-1.5 !text-xs`}>{d.incluir ? "Tirar" : "Incluir"}</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
