"use client";
/**
 * SalaEstudos — a "Sala de Estudos" do laboratório com o ESTUDO como artefato (flag ESTUDO_ARTEFATO; quem decide é
 * app/workstation/student/StudyRoomContent pela useEstudoFlag). Sem estudo aberto: a LISTA (os convites pendentes no
 * topo, "Novo estudo", os estudos por dia e "Estudos antigos"). Com um estudo: a SalaEstudo dele, e a lista vai para a
 * sidebar principal (BlueprintsSlot, por portal); em cima, as vistas "Arquivos" | "Blueprint" (a prancha do blueprint da
 * conversa aberta na sala) e o documento que o "Abrir" da sala pediu (diagrama, aula…), no centro da sala.
 * "Estudos antigos" = a Sala de hoje (o que vem em `antigos`: SalaBlueprint + "Abrir board compartilhado").
 *
 * O cartão "Abrir o estudo" do chat chega por EVT_ABRIR_ESTUDO_ARTEFATO, ou pelo pedido guardado em
 * lib/chat/conversasNav (a sala só monta quando a aba abre — o evento sai antes).
 * O "Abrir" de documento (EVT_ABRIR_DOC) só é atendido quando vem DESTA sala (origem "sala-estudo": o Visor marca, e
 * o clique dentro da sala marca o resto, como os cartões da conversa da lição). O chat de sempre fica montado escondido
 * e ignora essa origem (lib/chat/documentos).
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Archive, Plus, X } from "lucide-react";
import DocumentoArtefato from "@/components/studio/DocumentoArtefato";
import PranchaBlueprint from "@/components/blueprint/PranchaBlueprint";
import { useBlueprintsSlot } from "@/components/blueprint/BlueprintsSlot";
import type { BlueprintCliente } from "@/components/blueprint/useBlueprint";
import { consumirEstudoPedido, EVT_ABRIR_ESTUDO_ARTEFATO } from "@/lib/chat/conversasNav";
import { daSalaDoEstudo, EVT_ABRIR_DOC, marcarCliqueNaSalaEstudo, ROTULO_DOC, type DocArtefato } from "@/lib/chat/documentos";
import { agruparPorDia } from "@/lib/chat/threads";
import { tempoRelativo } from "@/lib/canal/sino";
import { pedirTexto } from "@/lib/ui/avisos";
import SalaEstudo from "./SalaEstudo";
import ListaColetivos from "@/components/coletivo/ListaColetivos";
import { C, CSS, LETRA } from "./estilo";
import { escolherContinuar, rotuloProgresso, type ResumoProgresso } from "@/lib/estudo/progressoAluno";

type ResumoCliente = { id: string; titulo: string; ownerId: string; donoNome?: string; papel: string; updatedAt: string;
  /** #926: o MEU progresso neste estudo (lições feitas de quantas) */
  progresso?: ResumoProgresso };
/** `em`: quando chegou (a hora do reenvio, se houve) — #917 */
type Convite = { id: string; estudoId: string; papel: string; titulo: string; deNome: string; em?: string | null };

/** #917: os mesmos nomes do Perfil e do pop-up ("como leitor / como editor"), não "(só leitura)" */
export const papelDoConvite = (papel: string): string => (papel === "editor" ? "como editor" : "como leitor");
type Aberto = { tipo: "estudo"; id: string } | { tipo: "antigos" } | null;
type Vista = "arquivos" | "blueprint" | "doc";

const JSON_H = { "Content-Type": "application/json" };
export const VAZIO = 'Nenhum estudo ainda. Peça no chat: "cria um estudo de …"';
const SEM_BLUEPRINT = "Nada desenhado ainda. Peça um blueprint à Aura e ele aparece aqui.";

async function lerJson<T>(url: string): Promise<T | null> {
  const r = await fetch(url, { cache: "no-store" }).catch(() => null);
  return r?.ok ? ((await r.json().catch(() => null)) as T | null) : null;
}

export default function SalaEstudos({ antigos }: { antigos?: ReactNode } = {}) {
  const [estudos, setEstudos] = useState<ResumoCliente[] | null>(null);
  const [erroLista, setErroLista] = useState(false);
  const [convites, setConvites] = useState<Convite[]>([]);
  const [aberto, setAberto] = useState<Aberto>(null);
  const [vista, setVista] = useState<Vista>("arquivos");
  const [doc, setDoc] = useState<DocArtefato | null>(null);
  const [conversa, setConversa] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const slot = useBlueprintsSlot();

  const carregar = useCallback(async () => {
    setErroLista(false);
    const [l, c] = await Promise.all([
      lerJson<{ estudos?: ResumoCliente[] }>("/api/estudo"),
      lerJson<{ convites?: Convite[] }>("/api/estudo/convites"),
    ]);
    if (Array.isArray(l?.estudos)) setEstudos(l!.estudos); else setErroLista(true);
    setConvites(Array.isArray(c?.convites) ? c!.convites : []);
  }, []);

  const abrir = useCallback((id: string) => {
    setAberto({ tipo: "estudo", id });
    setVista("arquivos"); setDoc(null); setConversa(null); setAviso(null);
  }, []);

  // ao montar: a lista e, se o cartão do chat pediu um estudo antes da aba abrir, ele
  useEffect(() => {
    void carregar();
    const pedido = consumirEstudoPedido();
    if (pedido) abrir(pedido);
  }, [carregar, abrir]);

  // o cartão "Abrir o estudo" com a sala já na tela
  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent<{ estudoId?: string }>).detail?.estudoId;
      consumirEstudoPedido();
      if (typeof id !== "string" || !id) return;
      abrir(id);
      void carregar();   // um estudo recém-criado pelo chat ainda não está na lista
    };
    window.addEventListener(EVT_ABRIR_ESTUDO_ARTEFATO, on);
    return () => window.removeEventListener(EVT_ABRIR_ESTUDO_ARTEFATO, on);
  }, [abrir, carregar]);

  // o "Abrir" de um documento DENTRO da sala (Visor, cartões da conversa): o documento vai pro centro dela
  const abertoRef = useRef<Aberto>(null);
  abertoRef.current = aberto;
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<DocArtefato>).detail;
      if (!daSalaDoEstudo(d) || abertoRef.current?.tipo !== "estudo" || !d || d.sala !== "estudos" || !d.artifactId) return;
      setDoc(d);
      setVista("doc");
    };
    window.addEventListener(EVT_ABRIR_DOC, on);
    return () => window.removeEventListener(EVT_ABRIR_DOC, on);
  }, []);
  const marcarClique = () => marcarCliqueNaSalaEstudo();

  const novoEstudo = async () => {
    if (ocupado) return;
    const titulo = await pedirTexto({ titulo: "Nome do estudo", dica: "Ex.: Anatomia do crânio", botao: "Criar" });
    if (!titulo) return;
    setOcupado(true); setAviso(null);
    const r = await fetch("/api/estudo", { method: "POST", headers: JSON_H, body: JSON.stringify({ titulo }) }).catch(() => null);
    const d = r?.ok ? await r.json().catch(() => null) : null;
    setOcupado(false);
    if (typeof d?.id !== "string") { setAviso("Não consegui criar o estudo agora. Tente de novo."); return; }
    abrir(d.id);
    void carregar();
  };

  const responder = async (c: Convite, aceitar: boolean) => {
    setAviso(null);
    const r = await fetch(`/api/estudo/convites/${encodeURIComponent(c.id)}`, { method: "POST", headers: JSON_H, body: JSON.stringify({ aceitar }) }).catch(() => null);
    if (!r?.ok) { setAviso("Não consegui responder o convite agora. Tente de novo."); return; }
    setConvites((cs) => cs.filter((x) => x.id !== c.id));
    if (aceitar) { abrir(c.estudoId); void carregar(); }
  };

  const voltar = () => { setAberto(null); setDoc(null); setVista("arquivos"); void carregar(); };

  const lista = (naSidebar: boolean) => (
    <ListaEstudos
      naSidebar={naSidebar} estudos={estudos} erro={erroLista} convites={convites} abertoId={aberto?.tipo === "estudo" ? aberto.id : null}
      // na sidebar o aviso não aparece aqui: com um estudo aberto ele mora na barra da sala (que existe com ou sem sidebar)
      ocupado={ocupado} aviso={naSidebar ? null : aviso} temAntigos={!!antigos}
      onAbrir={abrir} onNovo={() => void novoEstudo()} onAntigos={() => setAberto({ tipo: "antigos" })}
      onResponder={(c, a) => void responder(c, a)} onRecarregar={() => void carregar()}
    />
  );

  if (!aberto) {
    return (
      <div className="h-full overflow-y-auto" style={{ background: C.fundo, color: C.tinta, fontFamily: LETRA }}>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <div className="mx-auto max-w-[560px] px-5 py-8">
          <h1 className="mb-5 text-[22px] font-semibold tracking-[-0.01em]">Estudos</h1>
          {lista(false)}
        </div>
      </div>
    );
  }

  const barra = (filhos?: ReactNode) => (
    <div className="flex flex-none flex-wrap items-center gap-2 border-b px-3 py-1.5" style={{ background: C.fundo, borderColor: C.linha, color: C.tinta, fontFamily: LETRA }}>
      <button type="button" onClick={voltar} aria-label="Voltar aos estudos" className="z-foco flex items-center gap-1 rounded-[3px] px-2 py-1 text-[13px]" style={{ color: C.suave }}>
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Estudos
      </button>
      {filhos}
    </div>
  );

  if (aberto.tipo === "antigos") {
    return (
      <div className="flex h-full flex-col">
        {barra(<span className="text-[13px]" style={{ color: C.suave }}>Estudos antigos</span>)}
        <div className="relative min-h-0 flex-1">{antigos}</div>
      </div>
    );
  }

  const aba = (id: Vista, rotulo: ReactNode) => (
    <button
      role="tab" type="button" aria-selected={vista === id} onClick={() => setVista(id)}
      className="z-foco max-w-[260px] truncate rounded-[3px] px-2.5 py-1 text-[13px]"
      style={{ color: vista === id ? C.ambar : C.suave, boxShadow: vista === id ? `inset 0 -2px 0 ${C.ambar}` : undefined }}
    >
      {rotulo}
    </button>
  );
  const centro = vista === "doc" && doc ? (
    <div className="h-full bg-white dark:bg-[#070b14]"><DocumentoArtefato key={doc.artifactId} doc={doc} /></div>
  ) : vista === "blueprint" ? <BlueprintDaConversa scopeId={conversa} onVoltar={() => setVista("arquivos")} /> : undefined;

  return (
    <div className="flex h-full flex-col" onClickCapture={marcarClique}>
      {slot ? createPortal(lista(true), slot) : null}
      {barra(
        <div role="tablist" aria-label="Vista do estudo" className="flex min-w-0 items-center gap-1">
          {aba("arquivos", "Arquivos")}
          {aba("blueprint", "Blueprint")}
          {doc && (
            <span className="flex min-w-0 items-center">
              {aba("doc", `${ROTULO_DOC[doc.studioKind]?.nome ?? "Documento"}: ${doc.titulo}`)}
              <button type="button" aria-label="Fechar o documento" onClick={() => { setDoc(null); setVista("arquivos"); }} className="z-foco rounded-[3px] p-1" style={{ color: C.apagado }}>
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          )}
        </div>,
      )}
      {aviso && (
        <div role="alert" className="flex flex-none items-center gap-3 border-b px-4 py-2 text-[13px]" style={{ borderColor: C.linha, background: "rgba(255,107,122,.1)", color: C.coral, fontFamily: LETRA }}>
          <span>{aviso}</span>
          <button type="button" onClick={() => setAviso(null)} aria-label="Fechar o aviso" className="z-foco ml-auto rounded-[3px] p-1"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}
      <div className="min-h-0 flex-1">
        <SalaEstudo
          estudoId={aberto.id} centro={centro} onSairDoCentro={() => setVista("arquivos")} onConversaAtiva={setConversa}
          onEstudoApagado={voltar} onEstudoMudou={() => void carregar()}
        />
      </div>
    </div>
  );
}

/** a prancha do blueprint da conversa aberta na sala (só ver: editar é na Sala de hoje, em Estudos antigos) */
function BlueprintDaConversa({ scopeId, onVoltar }: { scopeId: string | null; onVoltar: () => void }) {
  const [lido, setLido] = useState<{ scopeId: string; bp: BlueprintCliente | null } | null>(null);
  useEffect(() => {
    if (!scopeId) return;
    let vivo = true;
    void lerJson<{ blueprint?: BlueprintCliente | null }>(`/api/blueprint?scopeId=${encodeURIComponent(scopeId)}`)
      .then((d) => { if (vivo) setLido({ scopeId, bp: d?.blueprint ?? null }); });
    return () => { vivo = false; };
  }, [scopeId]);
  const vazio = (texto: string, status = false) => (
    <div className="grid h-full place-items-center p-8 text-center">
      <div style={{ fontFamily: LETRA }}>
        <p role={status ? "status" : undefined} className="max-w-[34ch] text-[14px] leading-relaxed" style={{ color: C.suave }}>{texto}</p>
        {/* #926: um caminho de volta, em vez de deixar a pessoa presa numa tela vazia */}
        {!status && <button type="button" onClick={onVoltar} className="z-foco z-alvo mt-4 rounded-[3px] border px-3 py-1.5 text-[13px]" style={{ borderColor: C.fio, color: C.tinta }}>Voltar aos arquivos</button>}
      </div>
    </div>
  );
  if (!scopeId) return vazio(SEM_BLUEPRINT);
  if (!lido || lido.scopeId !== scopeId) return vazio("Abrindo o blueprint…", true);
  if (!lido.bp) return vazio(SEM_BLUEPRINT);
  return (
    <div className="relative h-full" style={{ background: "#0b2c4d" }}>
      <PranchaBlueprint id={lido.bp.id} doc={lido.bp.doc} acoes={{ podeEditar: false }} onFixar={() => {}} />
    </div>
  );
}

function ListaEstudos({ naSidebar, estudos, erro, convites, abertoId, ocupado, aviso, temAntigos, onAbrir, onNovo, onAntigos, onResponder, onRecarregar }: {
  naSidebar: boolean;
  estudos: ResumoCliente[] | null;
  erro: boolean;
  convites: Convite[];
  abertoId: string | null;
  ocupado: boolean;
  aviso: string | null;
  temAntigos: boolean;
  onAbrir: (id: string) => void;
  onNovo: () => void;
  onAntigos: () => void;
  onResponder: (c: Convite, aceitar: boolean) => void;
  onRecarregar: () => void;
}) {
  // na sidebar principal: as cores dela (vidro escuro), como a lista dos estudos da SalaEstudo
  const tinta = naSidebar ? "rgba(255,255,255,.75)" : C.tinta;
  const suave = naSidebar ? "rgba(255,255,255,.45)" : C.suave;
  const grupos = estudos ? agruparPorDia(estudos, (e) => Date.parse(e.updatedAt)) : [];
  // #926: "Continuar de onde parou" — só na lista grande, e só com um estudo começado e não terminado
  const continuar = !naSidebar && estudos ? escolherContinuar(estudos) : null;
  return (
    <div className={naSidebar ? "pb-1 pl-2 pr-1" : ""} style={{ fontFamily: LETRA, color: tinta }}>
      {convites.length > 0 && (
        <section role="region" aria-label="Convites" className="mb-3 rounded-[4px] border p-2" style={{ borderColor: "rgba(255,211,107,.35)", background: "rgba(255,211,107,.06)" }}>
          <h2 className="px-1 pb-1 text-[12px] font-semibold" style={{ color: C.ambar }}>Convites</h2>
          {convites.map((c) => (
            <div key={c.id} className="px-1 py-1">
              <p className="text-[12.5px] leading-snug">
                {c.deNome || "Alguém"} convidou você para “{c.titulo || "um estudo"}”{" "}
                <span style={{ color: suave }}>· {papelDoConvite(c.papel)}</span>
              </p>
              {c.em && Number.isFinite(Date.parse(c.em)) && (
                <time dateTime={c.em} title={new Date(c.em).toLocaleString("pt-BR")} className="block text-[11px]" style={{ color: suave }}>{tempoRelativo(Date.parse(c.em), Date.now())}</time>
              )}
              <div className="mt-1 flex gap-1.5">
                <button type="button" onClick={() => onResponder(c, true)} aria-label={`Aceitar e abrir o convite para ${c.titulo}`} className="z-foco rounded-[3px] px-2 py-0.5 text-[12px] font-semibold" style={{ background: C.ambar, color: C.fundo }}>Aceitar e abrir</button>
                <button type="button" onClick={() => onResponder(c, false)} aria-label={`Recusar o convite para ${c.titulo}`} className="z-foco rounded-[3px] border px-2 py-0.5 text-[12px]" style={{ borderColor: C.fio, color: suave }}>Recusar</button>
              </div>
            </div>
          ))}
        </section>
      )}

      {continuar?.progresso && (
        <section role="region" aria-label="Continuar de onde parou" className="mb-4 rounded-[6px] border p-4" style={{ borderColor: "rgba(255,211,107,.35)", background: "rgba(255,211,107,.06)" }}>
          <p className="text-[12px] font-semibold" style={{ color: C.ambar }}>Continuar de onde parou</p>
          <p className="mt-1 truncate text-[15px] font-semibold">{continuar.titulo}</p>
          <div className="mt-2 flex items-center gap-2.5">
            <Barra p={continuar.progresso} largura={120} />
            <span className="text-[12.5px]" style={{ color: suave }}>Passo {continuar.progresso.passo ?? continuar.progresso.feitas + 1} de {continuar.progresso.licoes}</span>
          </div>
          <button type="button" onClick={() => onAbrir(continuar.id)} className="z-foco z-alvo mt-3 rounded-[3px] px-4 py-1.5 text-[13.5px] font-semibold" style={{ background: C.ambar, color: C.fundo }}>Continuar →</button>
        </section>
      )}

      {/* #926: na lista grande, "Novo estudo" é o botão principal (âmbar); na sidebar fica discreto */}
      <button type="button" onClick={onNovo} disabled={ocupado} className={`z-foco flex items-center gap-1.5 rounded-[3px] text-[13px] font-semibold disabled:opacity-40 ${naSidebar ? "mb-2 px-2 py-1.5" : "mb-3 px-3 py-1.5"}`} style={naSidebar ? { color: tinta } : { background: C.ambar, color: C.fundo }}>
        <Plus className="h-3.5 w-3.5" aria-hidden /> Novo estudo
      </button>
      {aviso && <p role="alert" className="mb-2 px-2 text-[12.5px]" style={{ color: C.coral }}>{aviso}</p>}

      {estudos === null ? (
        erro ? (
          <p role="alert" className="px-2 py-2 text-[12.5px]" style={{ color: suave }}>
            Não consegui carregar os estudos.{" "}
            <button type="button" onClick={onRecarregar} className="font-semibold underline underline-offset-2">Tentar de novo</button>
          </p>
        ) : <p role="status" className="px-2 py-2 text-[12.5px]" style={{ color: suave }}>Carregando os estudos…</p>
      ) : estudos.length === 0 ? (
        <p className="px-2 py-2 text-[13px] leading-relaxed" style={{ color: suave }}>{VAZIO}</p>
      ) : grupos.map(({ grupo, nos }) => (
        <div key={grupo} className="mb-2">
          <p className="px-2 pb-1 pt-1 text-[12px]" style={{ color: suave }}>{grupo}</p>
          {nos.map((e) => {
            const sel = e.id === abertoId;
            return (
              <button
                key={e.id} type="button" onClick={sel ? undefined : () => onAbrir(e.id)} aria-current={sel ? "true" : undefined}
                className="z-foco flex w-full flex-col gap-1 rounded-[10px] px-2 py-1.5 text-left text-[13px]"
                style={{ color: sel ? C.ambar : tinta, background: sel ? "rgba(255,211,107,.08)" : undefined }}
              >
                <span className="w-full truncate">{e.titulo}</span>
                {/* #926: na lista grande, a 2ª linha diz onde a pessoa está (e de quem é o estudo) */}
                {!naSidebar && (
                  <span className="flex w-full min-w-0 items-center gap-2 text-[12px]" style={{ color: suave }}>
                    {e.progresso && e.progresso.licoes > 0 && <Barra p={e.progresso} largura={56} />}
                    <span className="shrink-0">{e.progresso ? rotuloProgresso(e.progresso) : ""}</span>
                    {e.donoNome && e.ownerId && e.papel !== "dono" && <span className="min-w-0 truncate">· com {e.donoNome}</span>}
                  </span>
                )}
                {naSidebar && e.donoNome && e.ownerId && e.papel !== "dono" && <span className="truncate text-[12px]" style={{ color: suave }}>de {e.donoNome}</span>}
              </button>
            );
          })}
        </div>
      ))}

      {/* #926: os coletivos ficam discretos, para não competir com o "Novo estudo" */}
      <ListaColetivos naSidebar={naSidebar} cores={{ tinta, suave, destaque: suave, erro: C.coral }} />

      {temAntigos && (
        <button type="button" onClick={onAntigos} className="z-foco mt-2 flex w-full items-center gap-1.5 rounded-[10px] px-2 py-1.5 text-left text-[12.5px]" style={{ color: suave }}>
          <Archive className="h-3.5 w-3.5" aria-hidden /> Estudos antigos
        </button>
      )}
    </div>
  );
}

/** a barrinha do progresso (verde = lições feitas) */
function Barra({ p, largura }: { p: ResumoProgresso; largura: number }) {
  const pct = p.licoes ? Math.min(100, Math.round((p.feitas / p.licoes) * 100)) : 0;
  return (
    <span aria-hidden className="relative inline-block h-[5px] shrink-0 rounded-[1px]" style={{ width: largura, background: "rgba(127,224,255,.16)" }}>
      <span className="absolute inset-y-0 left-0 rounded-[1px]" style={{ width: `${pct}%`, background: C.verde }} />
    </span>
  );
}
