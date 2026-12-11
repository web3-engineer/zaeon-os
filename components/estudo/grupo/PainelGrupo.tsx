"use client";
/**
 * PainelGrupo — a vista "Grupo" do estudo do grupo (fatia 3): o placar e as tarefas do projeto final.
 * Cada pessoa pega até 2 tarefas, entrega com prova (links + texto) e o Fiscal julga; o que ele não decide sozinho
 * espera o dono do estudo (Aprovar · Recusar). Visual da sala (components/estudo/estilo).
 * PainelGrupo = só a tela (a prévia /zz-grupo usa); PainelGrupoAberto = a mesma lendo e mandando pro servidor.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Plus, Trophy, X } from "lucide-react";
import type { Papel } from "@/lib/cartolina/access";
import { MAX_LINKS, NOME_PROVA, type EstadoTarefa } from "@/lib/estudo/tarefas/regras";
import type { LinhaPlacar, TarefaPublica } from "@/lib/estudo/tarefas/server";
import { C, CSS, LETRA } from "../estilo";
import { corPorId } from "../mapa/cores";

export type AcaoTarefa =
  | { acao: "pegar" | "largar"; tarefaId: string }
  | { acao: "entregar"; tarefaId: string; prova: { links: string[]; texto: string } }
  | { acao: "julgar"; tarefaId: string; decisao: "provada" | "recusada"; motivo?: string };

type Props = {
  tarefas: TarefaPublica[];
  placar: LinhaPlacar[];
  papel: Papel;
  eu: string;
  concluidoEm?: string | number | null;
  /** devolve o recado de erro do servidor, ou null se deu certo */
  onAcao: (a: AcaoTarefa) => Promise<string | null>;
};

const GRUPOS: { titulo: string; estados: EstadoTarefa[] }[] = [
  { titulo: "Para pegar", estados: ["aberta"] },
  { titulo: "Em andamento", estados: ["pega", "entregue"] },
  { titulo: "Esperando o dono do estudo", estados: ["aguardando"] },
  { titulo: "Provadas", estados: ["provada"] },
];
const NOME_ESTADO: Record<EstadoTarefa, string> = { aberta: "Livre", pega: "Fazendo", entregue: "Com o Fiscal", aguardando: "Esperando o dono", provada: "Provada" };
const COR_ESTADO: Record<EstadoTarefa, string> = { aberta: C.apagado, pega: C.ambar, entregue: C.traco, aguardando: C.ambar, provada: C.verde };

const botao = "z-foco z-alvo rounded-[4px] border px-2.5 py-1 text-[12.5px] disabled:opacity-50";

export default function PainelGrupo({ tarefas, placar, papel, eu, concluidoEm, onAcao }: Props) {
  const nomes = useMemo(() => new Map(placar.map((l) => [l.userId, l.nome])), [placar]);
  const nomeDe = (id?: string) => (!id ? undefined : id === eu ? "Você" : nomes.get(id) ?? "Alguém do grupo");
  const [aviso, setAviso] = useState<{ texto: string; tarefaId: string } | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [entregando, setEntregando] = useState<string | null>(null);
  const edita = papel === "dono" || papel === "editor";
  const minhasPegas = tarefas.filter((t) => t.donoId === eu && !t.final && ["pega", "entregue", "aguardando"].includes(t.estado)).length;

  const fazer = async (a: AcaoTarefa) => {
    setOcupado(a.tarefaId); setAviso(null);
    const erro = await onAcao(a).catch(() => "Não deu para falar com o servidor. Tente de novo.");
    setOcupado(null);
    if (erro) setAviso({ texto: erro, tarefaId: a.tarefaId }); else if (a.acao === "entregar") setEntregando(null);
    return erro;
  };

  return (
    <div className="h-full overflow-auto px-4 pb-8 pt-4" style={{ fontFamily: LETRA, color: C.tinta }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="mx-auto max-w-[820px]">
        <header className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[17px] font-semibold">Projeto do grupo</h2>
          <p className="text-[12.5px]" style={{ color: C.suave }}>
            {edita ? `Você está com ${minhasPegas} de 2 tarefas.` : "Você acompanha o grupo (leitor)."} O Fiscal confere cada entrega.
          </p>
        </header>
        {concluidoEm && (
          <p className="mt-3 flex items-center gap-2 rounded-[8px] border px-3 py-2 text-[13.5px]" style={{ borderColor: C.verde, color: C.verde }}>
            <Trophy className="h-4 w-4" aria-hidden /> Projeto concluído: a Entrega final foi provada. Quem provou tarefa ganhou o selo do projeto.
          </p>
        )}
        {/* o recado do servidor: lido pelo leitor de tela daqui e mostrado também no cartão da tarefa */}
        <p role="status" aria-live="polite" className="sr-only">{aviso?.texto ?? ""}</p>

        <section aria-labelledby="zg-placar" className="mt-1 rounded-[10px] border p-3" style={{ borderColor: C.fio, background: C.folha }}>
          <h3 id="zg-placar" className="text-[11px] uppercase tracking-[.16em]" style={{ color: C.apagado }}>Placar</h3>
          {placar.length ? (
            <ol className="mt-2 space-y-1.5">
              {placar.map((l, i) => (
                <li key={l.userId} className="flex items-center gap-3 text-[13.5px]">
                  <span className="w-5 text-right tabular-nums" style={{ color: C.apagado }}>{i + 1}</span>
                  <i aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: corPorId(l.userId) }} />
                  <span className="min-w-0 flex-1 truncate">{nomeDe(l.userId)}</span>
                  <span className="text-[12px]" style={{ color: C.suave }}>{l.provadas} provada{l.provadas === 1 ? "" : "s"}{l.emAndamento ? ` · ${l.emAndamento} em andamento` : ""}</span>
                  <span className="w-16 text-right font-semibold tabular-nums" style={{ color: C.ambarTexto }}>{l.pontos} pts</span>
                </li>
              ))}
            </ol>
          ) : <p className="mt-2 text-[13px]" style={{ color: C.apagado }}>Ninguém pontuou ainda. Pegue uma tarefa e entregue com prova.</p>}
        </section>

        {GRUPOS.map((g) => {
          const lista = tarefas.filter((t) => g.estados.includes(t.estado));
          if (!lista.length) return null;
          return (
            <section key={g.titulo} className="mt-5" aria-label={g.titulo}>
              <h3 className="text-[11px] uppercase tracking-[.16em]" style={{ color: C.apagado }}>{g.titulo} · {lista.length}</h3>
              <ul className="mt-2 space-y-2">
                {lista.map((t) => {
                  const minha = t.donoId === eu;
                  const v = t.veredito;
                  return (
                    <li key={t.id} className="rounded-[10px] border p-3" style={{ borderColor: minha ? C.ambar : C.fio, background: C.folha }}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold">
                            {t.final && <span className="mr-1.5 rounded-[3px] px-1.5 py-px text-[10.5px] font-medium uppercase tracking-wide" style={{ background: "rgba(255,211,107,.16)", color: C.ambarTexto }}>Final</span>}
                            {t.titulo}
                          </p>
                          <p className="mt-0.5 text-[12px]" style={{ color: C.suave }}>
                            <span aria-label={`peso ${t.peso} de 3`}>{"●".repeat(t.peso)}<span style={{ color: C.linha }}>{"●".repeat(Math.max(0, 3 - t.peso))}</span></span>
                            {" · "}prova: {NOME_PROVA[t.tipoProva] ?? t.tipoProva}{t.parte ? ` · ${t.parte}` : ""}
                          </p>
                        </div>
                        <span className="flex items-center gap-1.5 text-[12px]" style={{ color: COR_ESTADO[t.estado] }}>
                          {t.donoId && <i aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: corPorId(t.donoId) }} />}
                          {t.donoId ? `${nomeDe(t.donoId)} · ` : ""}{t.recusada ? "Refazer" : NOME_ESTADO[t.estado]}
                        </span>
                      </div>
                      {t.criterio && <p className="mt-2 text-[13px]" style={{ color: C.suave }}><span style={{ color: C.apagado }}>Critério: </span>{t.criterio}</p>}
                      {v && v.decisao !== "provada" && (
                        <p className="mt-2 text-[13px]" style={{ color: v.decisao === "recusada" ? C.coral : C.ambar }}>
                          {v.por === "dono" ? "Dono do estudo" : "Fiscal"}: {v.motivo}
                        </p>
                      )}
                      {v && v.decisao === "provada" && <p className="mt-2 text-[13px]" style={{ color: C.verde }}>{v.por === "dono" ? "Aprovada pelo dono" : "Fiscal"}: {v.motivo}</p>}
                      {t.prova && t.estado !== "pega" && (
                        <ul className="mt-2 flex flex-wrap gap-x-3 text-[12.5px]">
                          {t.prova.links.map((l) => <li key={l}><a href={l} target="_blank" rel="noopener noreferrer nofollow" className="z-foco underline" style={{ color: C.traco }}>{rotuloLink(l)}</a></li>)}
                        </ul>
                      )}

                      <div className="mt-3 flex flex-wrap gap-2">
                        {edita && t.estado === "aberta" && !t.final && (
                          <button type="button" disabled={ocupado === t.id || minhasPegas >= 2} onClick={() => void fazer({ acao: "pegar", tarefaId: t.id })} className={botao} style={{ borderColor: C.traco, color: C.traco }}
                            title={minhasPegas >= 2 ? "Você já tem 2 tarefas em andamento" : undefined}>Pegar</button>
                        )}
                        {minha && t.estado === "pega" && (
                          <button type="button" disabled={ocupado === t.id} onClick={() => void fazer({ acao: "largar", tarefaId: t.id })} className={botao} style={{ borderColor: C.fio, color: C.suave }}>Largar</button>
                        )}
                        {edita && ((minha && t.estado === "pega") || (t.final && t.estado === "aberta")) && entregando !== t.id && (
                          <button type="button" onClick={() => { setEntregando(t.id); setAviso(null); }} className={botao} style={{ borderColor: C.ambar, color: C.ambarTexto }}>Entregar</button>
                        )}
                        {papel === "dono" && t.estado === "aguardando" && t.donoId !== eu && (
                          <JulgarDono ocupado={ocupado === t.id} onJulgar={(decisao, motivo) => fazer({ acao: "julgar", tarefaId: t.id, decisao, motivo })} />
                        )}
                      </div>
                      {aviso?.tarefaId === t.id && <p className="mt-2 text-[13px]" style={{ color: C.coral }}>{aviso.texto}</p>}
                      {entregando === t.id && (
                        <FormEntrega tipo={t.tipoProva} ocupado={ocupado === t.id} onCancelar={() => setEntregando(null)}
                          onEnviar={(prova) => fazer({ acao: "entregar", tarefaId: t.id, prova })} />
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        {!tarefas.length && <p className="mt-6 text-[13px]" style={{ color: C.apagado }}>Este estudo ainda não tem tarefas de projeto.</p>}
      </div>
    </div>
  );
}

function rotuloLink(url: string): string {
  try { const u = new URL(url); return `${u.hostname.replace(/^www\./, "")}${u.pathname.length > 1 ? u.pathname.slice(0, 24) : ""}`; } catch { return url.slice(0, 40); }
}

function FormEntrega({ tipo, ocupado, onEnviar, onCancelar }: { tipo: string; ocupado: boolean; onEnviar: (p: { links: string[]; texto: string }) => Promise<string | null>; onCancelar: () => void }) {
  const [links, setLinks] = useState<string[]>([""]);
  const [texto, setTexto] = useState("");
  const campo = "z-foco w-full rounded-[4px] border bg-transparent px-2 py-1.5 text-[13px] outline-none";
  return (
    <form className="mt-3 space-y-2 rounded-[8px] border p-3" style={{ borderColor: C.linha }}
      onSubmit={(e) => { e.preventDefault(); void onEnviar({ links: links.map((l) => l.trim()).filter(Boolean), texto }); }}>
      <p className="text-[12.5px]" style={{ color: C.suave }}>A prova pedida: <b style={{ color: C.tinta }}>{NOME_PROVA[tipo] ?? tipo}</b>. Cole links públicos (vídeo no YouTube, fotos no Drive, commit no GitHub…) e conte o que fez.</p>
      {links.map((l, i) => (
        <input key={i} type="url" inputMode="url" placeholder="https://" aria-label={`Link ${i + 1} da prova`} value={l}
          onChange={(e) => setLinks((ls) => ls.map((x, j) => (j === i ? e.target.value : x)))} className={campo} style={{ borderColor: C.fio, color: C.tinta }} />
      ))}
      {links.length < MAX_LINKS && (
        <button type="button" onClick={() => setLinks((ls) => [...ls, ""])} className="z-foco flex items-center gap-1 text-[12.5px]" style={{ color: C.traco }}><Plus className="h-3.5 w-3.5" aria-hidden /> outro link</button>
      )}
      <textarea aria-label="O que você fez" placeholder="O que você fez e como a prova mostra isso" value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={2000}
        className={campo} style={{ borderColor: C.fio, color: C.tinta }} />
      <div className="flex gap-2">
        <button type="submit" disabled={ocupado} className={botao} style={{ borderColor: C.ambar, color: C.sobre, background: C.ambar }}>{ocupado ? "Enviando…" : "Enviar pro Fiscal"}</button>
        <button type="button" onClick={onCancelar} className={botao} style={{ borderColor: C.fio, color: C.suave }}>Cancelar</button>
      </div>
    </form>
  );
}

function JulgarDono({ ocupado, onJulgar }: { ocupado: boolean; onJulgar: (d: "provada" | "recusada", motivo?: string) => Promise<string | null> }) {
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  if (recusando) {
    return (
      <span className="flex w-full flex-wrap items-center gap-2">
        <input aria-label="Motivo da recusa" placeholder="O que falta?" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={400}
          className="z-foco min-w-[180px] flex-1 rounded-[4px] border bg-transparent px-2 py-1 text-[13px] outline-none" style={{ borderColor: C.fio, color: C.tinta }} />
        <button type="button" disabled={ocupado || !motivo.trim()} onClick={() => void onJulgar("recusada", motivo)} className={botao} style={{ borderColor: C.coral, color: C.coral }}>Recusar</button>
        <button type="button" onClick={() => setRecusando(false)} className={botao} style={{ borderColor: C.fio, color: C.suave }}>Voltar</button>
      </span>
    );
  }
  return (
    <>
      <button type="button" disabled={ocupado} onClick={() => void onJulgar("provada")} className={`${botao} flex items-center gap-1`} style={{ borderColor: C.verde, color: C.verde }}><Check className="h-3.5 w-3.5" aria-hidden /> Aprovar</button>
      <button type="button" disabled={ocupado} onClick={() => setRecusando(true)} className={`${botao} flex items-center gap-1`} style={{ borderColor: C.coral, color: C.coral }}><X className="h-3.5 w-3.5" aria-hidden /> Recusar</button>
    </>
  );
}

/** de quanto em quanto tempo o painel aberto relê (só com a aba visível) */
export const RELER_GRUPO_MS = 20_000;

type Dados = { tarefas: TarefaPublica[]; papel: Papel; eu: string; concluidoEm: string | null; placar: LinhaPlacar[] };

async function lerGrupo(estudoId: string): Promise<Dados | null> {
  try {
    const id = encodeURIComponent(estudoId);
    const [t, s] = await Promise.all([fetch(`/api/estudo/${id}/tarefas`, { cache: "no-store" }), fetch(`/api/estudo/${id}/score`, { cache: "no-store" })]);
    if (!t.ok || !s.ok) return null;
    const dt = await t.json(), ds = await s.json();
    return { tarefas: dt.tarefas ?? [], papel: dt.papel, eu: dt.eu, concluidoEm: dt.concluidoEm ?? ds.concluidoEm ?? null, placar: ds.placar ?? [] };
  } catch { return null; }
}

export function PainelGrupoAberto({ estudoId }: { estudoId: string }) {
  const [d, setD] = useState<Dados | null>(null);
  const [erro, setErro] = useState(false);
  const ler = useCallback(async (quieto = false) => {
    const r = await lerGrupo(estudoId);
    if (r) { setD(r); setErro(false); } else if (!quieto) setErro(true);
  }, [estudoId]);
  useEffect(() => { setD(null); void ler(); }, [ler]);
  useEffect(() => {
    const visivel = () => document.visibilityState !== "hidden";
    const t = setInterval(() => { if (visivel()) void ler(true); }, RELER_GRUPO_MS);
    const aoVoltar = () => { if (visivel()) void ler(true); };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", aoVoltar); };
  }, [ler]);
  const onAcao = useCallback(async (a: AcaoTarefa): Promise<string | null> => {
    const res = await fetch(`/api/estudo/${encodeURIComponent(estudoId)}/tarefas`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) });
    if (!res.ok) {
      const j = await res.json().catch(() => null);
      return typeof j?.error === "string" && j.error !== "Inválido" ? j.error : res.status === 403 ? "Você não pode fazer isso neste estudo." : "Não deu certo. Atualize e tente de novo.";
    }
    await ler(true);
    // o Fiscal julga em segundo plano: relê logo depois pra mostrar o veredito sem esperar o ciclo
    if (a.acao === "entregar") setTimeout(() => void ler(true), 8_000);
    return null;
  }, [estudoId, ler]);

  if (erro && !d) {
    return (
      <div className="grid h-full place-items-center text-[13px]" style={{ fontFamily: LETRA, color: C.suave }}>
        <div className="text-center">
          <p>Não deu para abrir o painel do grupo.</p>
          <button type="button" onClick={() => void ler()} className="z-foco mt-2 rounded-[4px] border px-3 py-1" style={{ borderColor: C.fio, color: C.traco }}>Tentar de novo</button>
        </div>
      </div>
    );
  }
  if (!d) return <div className="grid h-full place-items-center text-[13px]" style={{ fontFamily: LETRA, color: C.apagado }}>Abrindo o painel do grupo…</div>;
  return <PainelGrupo tarefas={d.tarefas} placar={d.placar} papel={d.papel} eu={d.eu} concluidoEm={d.concluidoEm} onAcao={onAcao} />;
}
