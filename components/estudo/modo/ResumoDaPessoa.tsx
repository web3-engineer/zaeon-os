"use client";
/**
 * ResumoDaPessoa — a vista "Resumo" da sala: UMA página com o que a pessoa já estudou e como ela foi (dez/2026, pedido do
 * dono). Em cima, o resultado: lições, acertos de primeira e tempo. Embaixo, cada lição que ela abriu: até onde foi, os
 * pontos principais e as perguntas (as bolinhas; o detalhe abre num toque). As que ela ainda não abriu são só uma linha.
 * "Editar" leva aos arquivos de sempre. As contas estão em lib/estudo/resultado.
 */
import { useEffect, useMemo, useRef } from "react";
import { ArrowRight, Check, Pencil, X } from "lucide-react";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import { duracao, resumoDoEstudo, type LicaoNoResumo, type PerguntaNoResumo, type ResultadoLicao } from "@/lib/estudo/resultado";
import type { NoEstudo } from "@/lib/estudo/tipos";
import type { ArquivoSala } from "../useEstudo";
import { C, LETRA, tom } from "../estilo";
import { corDaFase, menosMovimento } from "./estilo";
import LevarERever from "./LevarERever";

const comoFoi = (p: PerguntaNoResumo): { texto: string; cor: string } =>
  p.erros === undefined ? { texto: "Ainda não respondida", cor: C.apagado }
    : p.erros === 0 ? { texto: "Acertou de primeira", cor: C.verde }
      : p.erros > 0 ? { texto: `Acertou na ${p.erros + 1}ª tentativa`, cor: C.ambarTexto }
        : { texto: "Errou e ainda não acertou", cor: C.coral };

export default function ResumoDaPessoa({ titulo, arvore, feitas, resultados, arquivosDa, licao, edita, onEstudar, onEditar }: {
  titulo: string; arvore: NoEstudo[]; feitas: ReadonlySet<string>; resultados: Readonly<Record<string, ResultadoLicao>>;
  arquivosDa: (licaoId: string) => readonly ArquivoSala[];
  /** a lição escolhida nas engrenagens: a página vai até ela */
  licao: string | null; edita: boolean;
  /** abre a lição em "Estudar" */
  onEstudar?: (licaoId: string) => void;
  onEditar: () => void;
}) {
  const r = useMemo(() => resumoDoEstudo(arvore, feitas, resultados, arquivosDa), [arvore, feitas, resultados, arquivosDa]);
  const raiz = useRef<HTMLDivElement>(null), onde = useRef(licao);
  useEffect(() => {
    if (onde.current === licao) return; // abriu a página: começa do alto, no resultado
    onde.current = licao;
    if (licao) [...(raiz.current?.querySelectorAll<HTMLElement>("[data-licao]") ?? [])].find((x) => x.dataset.licao === licao)?.scrollIntoView?.({ block: "center", behavior: menosMovimento() ? "auto" : "smooth" });
  }, [licao]);
  const pct = r.respondidas ? Math.round((r.dePrimeira / r.respondidas) * 100) : null;
  const abriu = r.fases.some((f) => f.licoes.some((l) => l.aberta));
  return (
    <div ref={raiz} data-resumo="" className="mx-auto max-w-[760px] px-5 pb-24 pt-7 md:px-8 md:pt-10" style={{ fontFamily: LETRA, color: C.tinta }}>
      <header className="flex items-start gap-4">
        <h2 className="min-w-0 flex-1 text-[22px] font-bold leading-tight tracking-[-0.02em] md:text-[32px]">{titulo}</h2>
        <button type="button" onClick={onEditar} className="z-foco z-alvo mt-1 inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-[14px] font-semibold" style={{ borderColor: C.fio, background: C.folha }}>
          {edita ? <><Pencil className="h-4 w-4" aria-hidden /> Editar</> : "Ver os arquivos"}
        </button>
      </header>
      <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
        <Numero valor={`${r.feitas} de ${r.licoes}`} nome={r.licoes === 1 ? "lição feita" : "lições feitas"} />
        <Numero valor={pct === null ? "—" : `${pct}%`} nome={pct === null ? "de acerto" : `de acerto (${r.dePrimeira} de ${r.respondidas} de primeira)`} />
        <Numero valor={r.seg ? duracao(r.seg) : "—"} nome="estudando" />
      </dl>
      {!abriu && <p className="mt-8 text-[15.5px] leading-relaxed" style={{ color: C.suave }}>Você ainda não abriu nenhuma lição. O que você estudar aparece aqui, com os seus acertos.</p>}
      {r.fases.map((f, i) => (
        <section key={f.id} aria-label={f.titulo} className="mt-10">
          <h3 className="border-b pb-2 text-[18px] font-bold" style={{ borderColor: C.linha }}>{f.titulo}</h3>
          <ol>{f.licoes.map((l) => <Licao key={l.id} l={l} cor={corDaFase(i)} onEstudar={onEstudar} />)}</ol>
        </section>
      ))}
      <LevarERever titulo={titulo} arvore={arvore} resumo={r} resultados={resultados} arquivosDa={arquivosDa} onEstudar={onEstudar} />
    </div>
  );
}

function Numero({ valor, nome }: { valor: string; nome: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-[13.5px]" style={{ color: C.suave }}>{nome}</dt>
      <dd className="text-[24px] font-bold leading-tight tabular-nums md:text-[28px]">{valor}</dd>
    </div>
  );
}

function Licao({ l, cor, onEstudar }: { l: LicaoNoResumo; cor: string; onEstudar?: (id: string) => void }) {
  if (!l.aberta) {
    return (
      <li data-licao={l.id} className="flex items-baseline gap-3 border-b py-3 text-[15px]" style={{ borderColor: C.linha, color: C.apagado }}>
        <span className="w-8 shrink-0 tabular-nums">{l.numero}</span><span className="min-w-0 flex-1">{l.titulo}</span><span className="text-[13px]">não aberta</span>
      </li>
    );
  }
  const certas = l.perguntas.filter((p) => p.erros === 0).length, respondidas = l.perguntas.filter((p) => p.erros !== undefined).length;
  return (
    <li data-licao={l.id} className="border-b py-5" style={{ borderColor: C.linha }}>
      <div className="flex items-baseline gap-3">
        <span className="w-8 shrink-0 text-[15px] tabular-nums" style={{ color: C.suave }}>{l.numero}</span>
        <h4 className="min-w-0 flex-1 text-[17px] font-bold leading-snug">{l.titulo}</h4>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-[13.5px] font-semibold" style={{ color: l.feita ? C.verde : C.suave }}>
          {l.feita ? <><Check className="h-4 w-4" aria-hidden /> feita</> : `parou no card ${l.vistos} de ${l.total}`}{l.seg > 0 && <span className="font-normal" style={{ color: C.suave }}> · {duracao(l.seg)}</span>}
        </span>
      </div>
      <div className="md:pl-11">
        {!l.feita && l.total > 0 && <div aria-hidden className="mt-2.5 h-[3px] max-w-[220px] overflow-hidden rounded-full" style={{ background: C.linha }}><div className="h-full" style={{ width: `${(l.vistos / l.total) * 100}%`, background: cor }} /></div>}
        {l.topicos.length > 0 && <ul className={`mt-2.5 grid gap-1.5 text-[15px] leading-relaxed ${l.topicos.length > 1 ? "list-disc pl-5" : ""} [&_p]:m-0`} style={{ color: C.suave }}>{l.topicos.map((t, i) => <li key={i}><ChatMarkdown text={t} /></li>)}</ul>}
        {l.perguntas.length > 0 && (
          <details className="group mt-3">
            <summary className="z-foco inline-flex cursor-pointer list-none items-center gap-3 rounded-[6px] py-1 text-[14px] [&::-webkit-details-marker]:hidden">
              <span aria-hidden className="flex gap-1.5">{l.perguntas.map((p, i) => <i key={i} className="h-3 w-3 rounded-full border" style={{ borderColor: comoFoi(p).cor, background: p.erros === undefined ? "transparent" : comoFoi(p).cor }} />)}</span>
              <span style={{ color: C.tinta }}>{respondidas ? `${certas} de ${respondidas} de primeira` : "Nenhuma pergunta respondida"}</span>
              <span className="underline decoration-dotted underline-offset-4 group-open:hidden" style={{ color: C.traco }}>ver perguntas</span>
            </summary>
            <ul className="mt-2 grid gap-2">
              {l.perguntas.map((p, i) => {
                const c = comoFoi(p), Ic = p.erros === undefined ? null : p.erros < 0 ? X : Check;
                return (
                  <li key={i} className="rounded-[10px] px-3.5 py-2.5 text-[14.5px]" style={{ background: tom(C.traco, 8) }}>
                    <div className="[&_p]:m-0"><ChatMarkdown text={p.pergunta} /></div>
                    <p className="mt-1 flex items-center gap-1.5 text-[13.5px] font-semibold" style={{ color: c.cor }}>{Ic && <Ic className="h-3.5 w-3.5" aria-hidden />}{c.texto}</p>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
        {onEstudar && <button type="button" onClick={() => onEstudar(l.id)} className="z-foco z-alvo mt-2 inline-flex items-center gap-1.5 rounded-full py-1 text-[14px] font-semibold" style={{ color: C.traco }}>{l.feita ? "Rever" : "Continuar"} <ArrowRight className="h-4 w-4" aria-hidden /></button>}
      </div>
    </li>
  );
}
