"use client";
/**
 * SalaColetiva — a sala de estudo coletivo (folha branca, sem malha). Três colunas (no celular, uma embaixo da outra):
 *   esquerda: os temas que a pessoa JÁ VÊ (o começo) + "+N temas à frente" — o resto fica escondido até o teste;
 *   centro:   o board principal — a conversa individual com a Aura sobre o tema em foco | o quadro do tema;
 *             com domínio ≥ 80%, "Fazer o teste deste tema" (o teste individual destrava o próximo);
 *   direita:  a turma, o teste coletivo e a conversa da turma.
 * `conversaTurma` e `chat` existem pra prévia (/zz-coletivo) mostrar a tela sem rede.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { SalaDTO, TesteSalaDTO } from "@/lib/coletivo/server";
import type { TemaNaSala } from "@/lib/coletivo/progresso";
import type { ApiColetivo } from "./api";
import ChatIndividual from "./ChatIndividual";
import ColunaTurma from "./ColunaTurma";
import QuadroTema from "./QuadroTema";
import RodaDaTurma from "./RodaDaTurma";
import type { SalaAoVivo } from "./useSalaAoVivo";
import TesteIndividual from "./TesteIndividual";
import { CSS_COLETIVO, LETRA_P, P, ROTULO_STATUS } from "./estilo";

type Vista = "conversa" | "quadro" | "teste";

/** o tema em foco ao abrir: o primeiro que ainda não foi aprovado (senão o último) */
export function focoInicial(temas: TemaNaSala[]): string | null {
  return (temas.find((t) => t.status === "liberado" || t.status === "pronto_pro_teste") ?? temas[temas.length - 1])?.id ?? null;
}

export default function SalaColetiva({ sala, api, vivo, conversaTurma, chat, onMudou }: {
  sala: SalaDTO;
  api: ApiColetivo;
  /** presença, balões de fala e áudio (useSalaAoVivo; a prévia passa um de mentira) */
  vivo: SalaAoVivo;
  conversaTurma: ReactNode;
  /** prévia: um chat de mentira no lugar do de verdade */
  chat?: (foco: TemaNaSala) => ReactNode;
  /** algo mudou no servidor (turno, teste): a página relê a sala */
  onMudou: () => void;
}) {
  const temas = sala.eu.temas;
  const [focoId, setFocoId] = useState<string | null>(() => focoInicial(temas));
  const foco = temas.find((t) => t.id === focoId) ?? temas[0] ?? null;
  const [vista, setVista] = useState<Vista>("conversa");
  const [teste, setTeste] = useState<TesteSalaDTO | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const temasPorId = useMemo(() => new Map(temas.map((t) => [t.id, t.title])), [temas]);
  const liberados = useMemo(() => temas.filter((t) => t.status !== "escondido"), [temas]);

  // um tema que estava em foco pode ter mudado de status (aprovado): o foco fica; se sumiu, volta pro começo
  useEffect(() => { if (!temas.some((t) => t.id === focoId)) setFocoId(focoInicial(temas)); }, [temas, focoId]);

  const comecarTeste = async () => {
    if (!foco) return;
    setAviso(null);
    const r = await api.comecarTeste(foco.id);
    if (r.teste) { setTeste(r.teste); setVista("teste"); } else setAviso(r.erro ?? "Não deu pra começar o teste agora.");
  };
  const individualAberto = sala.tarefas.find((t) => t.tipo === "individual" && t.nodeId === foco?.id);

  return (
    <div className="zc-claro zc-sala min-h-full lg:h-full lg:min-h-0" style={{ background: P.papel, color: P.tinta, fontFamily: LETRA_P }}>
      <style dangerouslySetInnerHTML={{ __html: CSS_COLETIVO }} />

      <nav aria-label="Temas" className="min-h-0 overflow-y-auto border-r p-3" style={{ borderColor: P.linha, background: P.mesa }}>
        <p className="text-[11.5px] uppercase tracking-[0.06em]" style={{ color: P.suave }}>Estudo coletivo</p>
        <h1 className="mb-3 text-[16px] font-semibold leading-tight">{sala.titulo}</h1>
        <ol className="space-y-1">
          {temas.map((t) => {
            const sel = t.id === foco?.id;
            return (
              <li key={t.id}>
                <button
                  type="button" onClick={() => { setFocoId(t.id); if (vista === "teste") setVista("conversa"); }} aria-current={sel ? "true" : undefined}
                  className="zc-foco w-full rounded-[8px] px-2 py-1.5 text-left" style={{ background: sel ? P.papel : undefined, border: `1px solid ${sel ? P.linha : "transparent"}` }}
                >
                  <span className="block text-[13.5px] font-medium">{t.title}</span>
                  <span className="block text-[11.5px]" style={{ color: t.status === "aprovado" || t.status === "validado" ? P.verde : t.status === "pronto_pro_teste" ? P.ambar : P.suave }}>
                    {ROTULO_STATUS[t.status]}{t.revisar ? " · vale revisar" : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {sala.eu.aFrente > 0 && (
          <p className="mt-3 px-2 text-[12.5px]" style={{ color: P.suave }}>
            +{sala.eu.aFrente} {sala.eu.aFrente === 1 ? "tema" : "temas"} à frente — abrem quando você passar no teste.
          </p>
        )}
      </nav>

      <main className="flex min-h-[70vh] min-w-0 flex-col lg:min-h-0">
        <RodaDaTurma turma={sala.turma} euId={sala.euId} vivo={vivo} />
        {foco ? (
          <>
            <header className="flex flex-none flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2" style={{ borderColor: P.linha }}>
              <h2 className="text-[15px] font-semibold">{foco.title}</h2>
              <div className="flex items-center gap-1.5" aria-label={`Domínio de ${foco.title}: ${Math.round(foco.mastery * 100)}%`}>
                <span className="h-1.5 w-24 overflow-hidden rounded-full" style={{ background: P.linha }}>
                  <span className="block h-full rounded-full" style={{ width: `${Math.round(foco.mastery * 100)}%`, background: foco.mastery >= 0.8 ? P.verde : P.caneta }} />
                </span>
                <span className="text-[12px]" style={{ color: P.suave }}>{Math.round(foco.mastery * 100)}%</span>
              </div>
              <div role="tablist" aria-label="Vista" className="ml-auto flex gap-1">
                {(["conversa", "quadro"] as const).map((v) => (
                  <button key={v} role="tab" aria-selected={vista === v} type="button" onClick={() => setVista(v)} className="zc-foco rounded-[6px] px-2.5 py-1 text-[13px]" style={{ background: vista === v ? "#eef2fb" : undefined, color: vista === v ? P.caneta : P.suave, fontWeight: vista === v ? 600 : 400 }}>
                    {v === "conversa" ? "Conversa" : "Quadro do tema"}
                  </button>
                ))}
              </div>
              {(foco.status === "pronto_pro_teste" || individualAberto) && vista !== "teste" && (
                <button type="button" onClick={() => void comecarTeste()} className="zc-foco rounded-[8px] px-3 py-1 text-[13px] font-semibold text-white" style={{ background: P.verde }}>
                  {individualAberto ? "Continuar o teste" : "Fazer o teste deste tema"}
                </button>
              )}
            </header>
            {aviso && <p role="alert" className="flex-none px-4 py-2 text-[12.5px]" style={{ color: P.coral }}>{aviso}</p>}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {vista === "teste" && teste ? (
                <TesteIndividual key={teste.id} api={api} teste={teste} tema={foco.title} onFim={() => onMudou()} onFechar={() => { setVista("conversa"); onMudou(); }} />
              ) : vista === "quadro" ? (
                <QuadroTema key={foco.id} api={api} nodeId={foco.id} tema={foco.title} />
              ) : chat ? chat(foco) : (
                <ChatIndividual
                  salaId={sala.id} topicSlug={sala.topicSlug} topico={sala.topico} foco={foco} liberados={liberados}
                  onFixar={(texto) => api.acrescentar(foco.id, "da-conversa", texto, 2)} onTurno={onMudou}
                />
              )}
            </div>
          </>
        ) : (
          <p className="p-6 text-[13px]" style={{ color: P.suave }}>Os temas desta sala não carregaram. Recarregue a página.</p>
        )}
      </main>

      <ColunaTurma sala={sala} temasPorId={temasPorId} conversa={conversaTurma} onConvidar={sala.souDono ? () => api.convite() : undefined} />
    </div>
  );
}
