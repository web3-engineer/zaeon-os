"use client";

/**
 * ConversasSidebar — as conversas de UMA sala numa lista vertical à ESQUERDA, como no
 * ChatGPT/Claude. Substitui a antiga fila horizontal de abas (ThreadTabs) — muda o layout, não a rede:
 * o estado continua em lib/chat/threads e quem cria/troca/fecha é o chat da sala.
 *
 * - "+ Nova conversa" no topo; ativa destacada; renomear/excluir/sub-tema no hover; busca.
 * - Sub-conversas (sub-temas do mesmo nicho): um nível, recolhíveis sob a mãe (`parentId`).
 * - Recolhe num trilho fino (lembrado por sala, no aparelho). Tela estreita nasce recolhida.
 *
 * - Estudo como artefato (flag ESTUDO_ARTEFATO, só a Sala de Estudos): "Virar estudo" nas ações da conversa e, na que
 *   já está presa a um estudo, a etiqueta com o nome dele. Flag desligada (ou ainda carregando) = nada disso.
 *
 * Esquerda = CONVERSAS (o fio do diálogo). Documentos (TCC, pesquisa, PDFs) ficam no topo —
 * trocar de conversa aqui nunca troca o documento aberto lá.
 */
import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookPlus, ChevronRight, CornerDownRight, GitBranchPlus, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Pencil, Plus, Search, SquarePen, Trash2,
} from "lucide-react";
import { arvoreDeThreads, CHAVE_DO_GRUPO, GRUPOS_RECOLHIDOS, gruposDoDia, type GrupoDoDia, type Thread } from "@/lib/chat/threads";
import { useEstudoFlag } from "@/components/estudo/useEstudoFlag";
import { abrirEstudo } from "@/lib/chat/conversasNav";
import { avisar } from "@/lib/ui/avisos";
import { acharNasConversas, casaTitulo, rotuloDoAchado, type Achado } from "@/lib/chat/buscaNasMensagens";

const chaveRecolhida = (sala: string) => `zaeon.chat.sidebar.${sala}.recolhida`;

// #754: conversas de mais de 7 dias nascem RECOLHIDAS (clicar no título abre/fecha) — GRUPOS_RECOLHIDOS (lib/chat/threads).
// Hoje/Ontem/Últimos 7 dias ficam sempre à vista — só o que é antigo some pra não poluir.

export default function ConversasSidebar({
  sala, threads, ativa, ocupada, aoTrocar, aoCriar, aoFechar, aoRenomear, aoCriarSub, className = "", embutida = false, rotuloNova, mensagensDe,
}: {
  /** As mensagens que o aparelho guarda de uma conversa. Com isto, a busca olha também o texto delas (lib/chat/buscaNasMensagens). */
  mensagensDe?: (id: string) => readonly { role?: unknown; text?: unknown }[];
  /** "estudos" | "pesquisa" — cada sala lembra se a barra está recolhida. */
  sala: string;
  threads: readonly Thread[];
  /** null = nenhuma acesa (a sala está mostrando um documento, não a conversa). */
  ativa: string | null;
  /** id da conversa que está respondendo agora — ganha o ponto pulsando. */
  ocupada?: string | null;
  aoTrocar: (id: string) => void;
  aoCriar: () => void;
  aoFechar: (id: string) => void;
  aoRenomear: (id: string, titulo: string) => void;
  /** Sub-tema sob esta conversa. Sem isto, sem o botão. */
  aoCriarSub?: (paiId: string) => void;
  className?: string;
  /**
   * Dentro da SIDEBAR PRINCIPAL do app (components/chat/ConversasSlot): ocupa a largura dela, sem
   * coluna/borda própria e sem recolher — quem recolhe é a sidebar.
   */
  embutida?: boolean;
  /** "Nova conversa" (Estudos) · "Nova pesquisa" (Pesquisa) */
  rotuloNova?: string;
}) {
  const [recolhida, setRecolhida] = useState(false);
  useEffect(() => {
    try {
      const salvo = localStorage.getItem(chaveRecolhida(sala));
      if (salvo !== null) { setRecolhida(salvo === "1"); return; }
    } catch { /* ignore */ }
    setRecolhida(typeof window !== "undefined" && window.matchMedia?.("(max-width: 767px)").matches);
  }, [sala]);
  const alternar = () => {
    setRecolhida((v) => {
      try { localStorage.setItem(chaveRecolhida(sala), v ? "0" : "1"); } catch { /* ignore */ }
      return !v;
    });
  };

  const { t: traduzir, i18n } = useTranslation();
  // estudo como artefato: só com a flag CONFIRMADA (null = ainda carregando = nada muda)
  const estudoOn = useEstudoFlag() === true;
  const [virando, setVirando] = useState<string | null>(null);
  /** "Virar estudo": a conversa vira um estudo (ou já era: 409 traz o dele) e a Sala de Estudos abre nele */
  const virarEstudo = async (id: string) => {
    if (virando) return;
    setVirando(id);
    const r = await fetch("/api/estudo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ deConversa: id }) }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    setVirando(null);
    const estudoId = r?.ok ? d?.id : r?.status === 409 ? d?.estudoId : null;
    if (typeof estudoId === "string" && estudoId) abrirEstudo(estudoId);
    else avisar("Não consegui virar esta conversa em estudo agora. Tente de novo.", { tipo: "erro" });
  };
  const nova = rotuloNova ?? traduzir(sala === "pesquisa" ? "labSidebar.newResearch" : "labSidebar.newChat");
  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  // #841: sem internet a lista fica vazia (vem do servidor) — avisar, senão parece que as conversas sumiram
  const [semRede, setSemRede] = useState(false);
  useEffect(() => {
    const sync = () => setSemRede(typeof navigator !== "undefined" && navigator.onLine === false);
    sync();
    window.addEventListener("online", sync); window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);
  // #837: na tela de toque as ações de uma conversa ficam no "⋯" (sempre à vista, elas espremiam o nome em "faça u…")
  const [acoesDe, setAcoesDe] = useState<string | null>(null);
  // Mães abertas no acordeão. A mãe da conversa ativa abre sozinha (senão a ativa some).
  const [abertas, setAbertas] = useState<Record<string, boolean>>({});
  const arvore = useMemo(() => arvoreDeThreads(threads), [threads]);
  useEffect(() => {
    const mae = threads.find((t) => t.id === ativa)?.parentId;
    if (mae) setAbertas((a) => (a[mae] ? a : { ...a, [mae]: true }));
  }, [ativa, threads]);

  // #754: estado por grupo de dia. Default: antigos (>7 dias) recolhidos. Buscando ou com a conversa ativa dentro, abre.
  const [gruposAbertos, setGruposAbertos] = useState<Record<string, boolean>>({});
  const alternarGrupo = (g: GrupoDoDia) =>
    setGruposAbertos((s) => ({ ...s, [g]: !(s[g] ?? !GRUPOS_RECOLHIDOS.has(g)) }));

  const termo = busca.trim().toLowerCase();
  // o texto das mensagens só é lido com 3 letras ou mais, e de novo só quando o termo ou a lista muda
  const achados = useMemo(() => (mensagensDe && termo ? acharNasConversas(threads.map((t) => t.id), termo, mensagensDe) : new Map<string, Achado>()), [threads, termo, mensagensDe]);
  const nos = useMemo(() => {
    if (!termo) return arvore;
    const casa = (t: Thread) => casaTitulo(t.titulo, termo) || achados.has(t.id);
    return arvore
      .map((n) => ({ thread: n.thread, filhas: casa(n.thread) ? n.filhas : n.filhas.filter(casa) }))
      .filter((n) => casa(n.thread) || n.filhas.length);
  }, [arvore, termo, achados]);

  if (recolhida && !embutida) {
    return (
      <nav aria-label={traduzir("labSidebar.conversations")} className={`shrink-0 w-11 flex flex-col items-center gap-1 py-2 border-r border-slate-200 dark:border-white/10 ${className}`}>
        <button type="button" onClick={alternar} className={BTN_ICONE} aria-label={traduzir("labSidebar.showChats")} title={traduzir("labSidebar.showChats")}>
          <PanelLeftOpen size={16} />
        </button>
        <button type="button" onClick={aoCriar} className={BTN_ICONE} aria-label={nova} title={nova}>
          <SquarePen size={16} />
        </button>
      </nav>
    );
  }

  const linha = (t: Thread, filha: boolean, temFilhas = false) => {
    const atual = t.id === ativa;
    if (editando === t.id) {
      return (
        <EditorTitulo
          key={t.id}
          inicial={t.titulo}
          recuo={filha}
          onSalvar={(v) => { setEditando(null); if (v && v !== t.titulo) aoRenomear(t.id, v); }}
          onCancelar={() => setEditando(null)}
        />
      );
    }
    if (confirmando === t.id) {
      const nFilhas = filha ? 0 : threads.filter((x) => x.parentId === t.id).length;
      return (
        <div key={t.id} data-gaveta-fica className={`flex items-center gap-1 rounded-lg px-2 py-1.5 bg-rose-500/10 ${filha ? "ml-5" : ""}`}>
          <span className="flex-1 min-w-0 text-[12px] font-semibold text-rose-700 dark:text-rose-200 truncate">
            {traduzir(nFilhas ? "labSidebar.confirmTopics" : "labSidebar.confirm", { count: nFilhas })}
          </span>
          <button type="button" autoFocus onClick={() => { setConfirmando(null); aoFechar(t.id); }} className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-600 text-white">{traduzir("labSidebar.delete")}</button>
          <button type="button" onClick={() => setConfirmando(null)} className="px-2 py-0.5 rounded-md text-[11px] font-bold text-slate-600 dark:text-white/70 hover:bg-slate-900/5 dark:hover:bg-white/10">{traduzir("labSidebar.cancel")}</button>
        </div>
      );
    }
    return (
      <div
        key={t.id}
        className={`group/conv relative flex flex-wrap items-center gap-1 rounded-lg pr-1 transition-colors ${
          filha ? "ml-3 pl-1" : "pl-1"
        } ${
          atual
            ? "bg-slate-900/[0.07] dark:bg-white/[0.10] text-slate-900 dark:text-white"
            : "text-slate-700 dark:text-white/75 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]"
        }`}
      >
        {filha ? (
          <CornerDownRight size={12} className="shrink-0 text-slate-400 dark:text-white/35" aria-hidden />
        ) : temFilhas ? (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setAbertas((a) => ({ ...a, [t.id]: !a[t.id] })); }}
            data-gaveta-fica aria-label={traduzir(abertas[t.id] ? "labSidebar.hideTopics" : "labSidebar.showTopics")}
            aria-expanded={!!abertas[t.id]}
            className="shrink-0 w-4 h-4 flex items-center justify-center rounded text-slate-500 dark:text-white/50 hover:text-slate-900 dark:hover:text-white"
          >
            <ChevronRight size={12} className={`transition-transform ${abertas[t.id] ? "rotate-90" : ""}`} />
          </button>
        ) : (
          <span className="shrink-0 w-4" aria-hidden />
        )}
        <button
          type="button"
          onClick={() => aoTrocar(t.id)}
          onKeyDown={(e) => { if (e.key === "F2") { e.preventDefault(); setEditando(t.id); } }}
          aria-current={atual ? "true" : undefined}
          // #733: a data saiu do lado do nome (ela roubava o espaço); fica no título do grupo e, exata, ao passar o mouse
          title={`${t.titulo} · ${new Date(t.criadaEm).toLocaleString(i18n.resolvedLanguage, { dateStyle: "short", timeStyle: "short" })}`}
          className="flex-1 min-w-0 flex items-center gap-1.5 py-1.5 text-left rounded-md outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
        >
          {ocupada === t.id && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse shrink-0" aria-label={traduzir("labSidebar.replyingShort")} />}
          {/* #837: no toque, o nome inteiro em até 2 linhas */}
          <span className={`flex-1 min-w-0 truncate [@media(hover:none)]:whitespace-normal [@media(hover:none)]:line-clamp-2 [@media(hover:none)]:break-words text-[13px] ${atual ? "font-semibold" : "font-medium"}`}>{t.titulo}</span>
          {estudoOn && t.estudoTitulo && (
            <span title={`Estudo: ${t.estudoTitulo}`} className="shrink-0 max-w-[45%] truncate rounded px-1.5 py-px text-[10.5px] font-semibold bg-amber-400/15 text-amber-700 dark:text-amber-200">{t.estudoTitulo}</span>
          )}
        </button>
        {/* a busca achou o termo DENTRO da conversa: o trecho, embaixo do nome (basis-full = linha própria) */}
        {termo && achados.has(t.id) && (
          <button type="button" tabIndex={-1} data-achado onClick={() => aoTrocar(t.id)} title={rotuloDoAchado(achados.get(t.id)!)} className="basis-full min-w-0 pl-5 pr-1 pb-1.5 -mt-1 text-left text-[11.5px] leading-snug text-slate-500 dark:text-white/50"><span className="line-clamp-2 break-words">{rotuloDoAchado(achados.get(t.id)!)}</span></button>
        )}
        {/* Ações no hover (e com foco de teclado); na ativa ficam sempre à mão.
            #733: escondidas, NÃO ocupam espaço (antes ficavam invisíveis, mas tomavam uns 70 px do nome) */}
        {/* #837: no toque, o "⋯" mostra as ações numa linha embaixo do nome */}
        <button type="button" onClick={(e) => { e.stopPropagation(); setAcoesDe((a) => (a === t.id ? null : t.id)); }}
          data-gaveta-fica aria-expanded={acoesDe === t.id} aria-label={`${traduzir("labSidebar.actions")} · ${t.titulo}`}
          className="hidden [@media(hover:none)]:flex shrink-0 w-9 h-9 items-center justify-center rounded-md text-slate-500 dark:text-white/55">
          <MoreHorizontal size={16} />
        </button>
        {/* #845: o mostrar-no-hover/foco só vale com mouse — no toque, o `group-focus-within` (mais específico) vencia o
            esconder e, depois de tocar numa ação, os 3 ícones voltavam a espremer o nome. No toque, só o ⋯ abre. */}
        <span className={`shrink-0 items-center hidden ${atual ? "[@media(hover:hover)]:flex" : "[@media(hover:hover)]:group-hover/conv:flex [@media(hover:hover)]:group-focus-within/conv:flex"} ${acoesDe === t.id ? "[@media(hover:none)]:flex [@media(hover:none)]:basis-full [@media(hover:none)]:justify-end [@media(hover:none)]:gap-2 [@media(hover:none)]:pb-1" : ""}`}>
          {!filha && aoCriarSub && (
            <button type="button" onClick={(e) => { e.stopPropagation(); aoCriarSub(t.id); setAbertas((a) => ({ ...a, [t.id]: true })); }} className={BTN_MINI} aria-label={`${traduzir("labSidebar.newTopic")} · ${t.titulo}`} title={traduzir("labSidebar.newTopic")}>
              <GitBranchPlus size={12} />
            </button>
          )}
          {estudoOn && sala === "estudos" && !t.estudoId && (
            <button type="button" onClick={(e) => { e.stopPropagation(); void virarEstudo(t.id); }} disabled={!!virando} className={`${BTN_MINI} disabled:opacity-40`} data-gaveta-fica aria-label={`Virar estudo · ${t.titulo}`} title="Virar estudo">
              <BookPlus size={12} />
            </button>
          )}
          <button type="button" onClick={(e) => { e.stopPropagation(); setEditando(t.id); }} className={BTN_MINI} data-gaveta-fica aria-label={`${traduzir("labSidebar.rename")} · ${t.titulo}`} title={traduzir("labSidebar.rename")}>
            <Pencil size={12} />
          </button>
          <button type="button" onClick={(e) => { e.stopPropagation(); setConfirmando(t.id); }} className={`${BTN_MINI} hover:!text-rose-600 dark:hover:!text-rose-300`} data-gaveta-fica aria-label={`${traduzir("labSidebar.delete")} · ${t.titulo}`} title={traduzir("labSidebar.delete")}>
            <Trash2 size={12} />
          </button>
        </span>
      </div>
    );
  };

  return (
    <nav aria-label={traduzir("labSidebar.conversations")} className={`${embutida ? "flex-1 w-full" : "shrink-0 w-[248px] max-w-[70vw] border-r border-slate-200 dark:border-white/10"} flex flex-col min-h-0 ${className}`}>
      {!embutida && (
        <div className="flex items-center gap-1 px-2.5 pt-2.5 pb-1">
          <span className="flex-1 text-[10px] font-black uppercase tracking-[0.16em] text-slate-500 dark:text-white/50">{traduzir("labSidebar.conversations")}</span>
          <button type="button" onClick={alternar} className={BTN_ICONE} data-gaveta-fica aria-label={traduzir("labSidebar.hideChats")} title={traduzir("labSidebar.hideChats")}>
            <PanelLeftClose size={15} />
          </button>
        </div>
      )}
      <div className={`${embutida ? "px-0" : "px-2"} pb-1.5`}>
        <button
          type="button"
          onClick={aoCriar}
          title={nova}
          aria-label={nova}
          className={`w-full flex items-center gap-2 rounded-lg font-semibold transition-colors ${embutida
            ? "px-2 py-1.5 text-[12px] text-slate-700 dark:text-white/75 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06]"
            : "px-2.5 py-2 text-[13px] text-slate-800 dark:text-white/90 border border-slate-200 dark:border-white/10 hover:border-cyan-400/60 hover:text-cyan-700 dark:hover:text-cyan-200"}`}
        >
          {embutida ? <><Plus size={14} /> {traduzir("labSidebar.new")}</> : <><SquarePen size={14} /> {nova}</>}
        </button>
      </div>
      {threads.length > 4 && (
        <div className="px-2 pb-1.5">
          <label className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-500 dark:text-white/50 focus-within:ring-2 focus-within:ring-cyan-500/60">
            <Search size={13} aria-hidden />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape") setBusca(""); }}
              placeholder={traduzir("labSidebar.search")}
              aria-label={traduzir("labSidebar.search")}
              className="flex-1 min-w-0 bg-transparent text-[16px] [@media(hover:hover)_and_(pointer:fine)]:text-[12px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/40 outline-none"
            />
          </label>
        </div>
      )}
      <div className={`flex-1 min-h-0 overflow-y-auto custom-scrollbar ${embutida ? "px-0" : "px-2"} pb-2 flex flex-col gap-0.5`}>
        {semRede && (
          <p role="status" className="mx-1 my-1 rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 py-2 text-[12px] text-amber-800 dark:text-amber-100">{traduzir("labSidebar.offline")}</p>
        )}
        {nos.length === 0 && (
          <p className="px-2 py-3 text-[12px] text-slate-500 dark:text-white/45">{traduzir(termo ? "labSidebar.noResults" : "labSidebar.empty")}</p>
        )}
        {/* #733: separada por dia (Hoje, Ontem, Últimos 7 dias…), a mais nova em cima */}
        {/* #754: títulos viram botões — grupos de mais de 7 dias nascem recolhidos */}
        {gruposDoDia(nos).map(({ grupo, nos: doGrupo }) => {
          const temAtiva = !!ativa && doGrupo.some(({ thread, filhas }) => thread.id === ativa || filhas.some((f) => f.id === ativa));
          const nomeGrupo = traduzir(CHAVE_DO_GRUPO[grupo]);
          const aberto = !!termo || temAtiva || (gruposAbertos[grupo] ?? !GRUPOS_RECOLHIDOS.has(grupo));
          return (
            <section key={grupo} aria-label={nomeGrupo} className="flex flex-col gap-0.5">
              {/* h3 mantém o papel de cabeçalho (acessibilidade/#733); o botão dentro é o controle de abrir/fechar */}
              <h3 className="m-0">
                <button
                  type="button"
                  data-gaveta-fica
                  onClick={() => alternarGrupo(grupo)}
                  aria-expanded={aberto}
                  className="w-full flex items-center gap-1 px-2 pt-2 pb-0.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-white/45 hover:text-slate-700 dark:hover:text-white/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500 rounded"
                >
                  <ChevronRight size={11} aria-hidden className={`transition-transform ${aberto ? "rotate-90" : ""}`} />
                  {nomeGrupo}
                </button>
              </h3>
              {aberto && doGrupo.map(({ thread, filhas }) => (
                <div key={thread.id} className="flex flex-col gap-0.5">
                  {linha(thread, false, filhas.length > 0)}
                  {filhas.length > 0 && (abertas[thread.id] || !!termo) && filhas.map((f) => linha(f, true))}
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </nav>
  );
}

const BTN_ICONE =
  "w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-white/55 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500";
// #713: em tela de toque, 44 px (o tamanho do dedo); com mouse, como antes
const BTN_MINI =
  "w-6 h-6 [@media(hover:none)]:w-11 [@media(hover:none)]:h-11 rounded-md flex items-center justify-center text-slate-500 dark:text-white/55 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500";

function EditorTitulo({ inicial, recuo, onSalvar, onCancelar }: {
  inicial: string;
  recuo: boolean;
  onSalvar: (v: string) => void;
  onCancelar: () => void;
}) {
  const [v, setV] = useState(inicial);
  const ref = useRef<HTMLInputElement>(null);
  const { t: traduzir } = useTranslation();
  const feito = useRef(false);
  useEffect(() => { ref.current?.select(); }, []);
  const salvar = () => { if (feito.current) return; feito.current = true; onSalvar(v.trim()); };
  return (
    <input
      ref={ref}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); salvar(); }
        else if (e.key === "Escape") { e.preventDefault(); feito.current = true; onCancelar(); }
      }}
      onBlur={salvar}
      aria-label={traduzir("labSidebar.newName")}
      maxLength={80}
      className={`rounded-lg px-2 py-1.5 text-[13px] font-medium bg-white dark:bg-white/10 text-slate-900 dark:text-white border border-cyan-400/60 outline-none ${recuo ? "ml-5" : ""}`}
    />
  );
}
