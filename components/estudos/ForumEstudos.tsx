"use client";
/**
 * ForumEstudos — o BOARD COMPARTILHADO como FÓRUM (docs/superpowers/specs/2026-12-06-forum-estudos-design.md).
 * Um FEED sobre os MESMOS cards do canvas: cada TEMA (card sem pai) é um card de cabeçalho, o mais novo em cima; os
 * SUBCARDS (conversas, subtópicos, respostas da IA, vídeos fixados) ficam embaixo, recuados e ligados por uma linha.
 * Em cada card: o "+" (Subtópico · Perguntar à IA · Vídeo de referência), a DISCUSSÃO (💬, várias pessoas), editar e
 * apagar (com Desfazer; no fórum, apagar um tema leva os subcards junto). "Ver como board" volta ao canvas.
 * A conversa por mensagem (balões) e a voz (ConversaDoBoard) continuam no canto.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Headphones, LayoutGrid, MessageCircle, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import { LARGURA, filhosDe, lugarLivre, novoIdCard, numerosDosCards, posicaoDoFilho, proximoNum, type CardEstudo, type TipoCard } from "@/lib/estudos/board";
import { arvoreDoTema, cardVazio, subarvore, temasDoFeed } from "@/lib/estudos/forum";
import type { useBoardEstudos, BoardCliente } from "./useBoardEstudos";
import type { FalaNoBoard } from "./useFalaNoBoard";
import ConversaDoBoard, { BalaoDeFala } from "./ConversaDoBoard";
import ComentariosDoCard from "./ComentariosDoCard";
import ModalVideo from "./ModalVideo";
import ConvitesBoard from "./ConvitesBoard";
import SeletorBoards from "./SeletorBoards";
import { useFecharFora } from "./fecharFora";
import { AZUL, COR, CSS_BARRA_BOARD, ROTULO, alfa } from "./estiloCards";

/** #947 PR 2: celular deitado — os botões da barra do fórum descem de 36 para 32 px (ainda fáceis de tocar) */
export const CSS_BARRA_FORUM_DEITADO = "@media (max-height:500px) and (pointer:coarse){[data-barra-forum] button{min-height:32px;padding-top:0;padding-bottom:0}}";

/** quanto tempo o "Desfazer" fica na tela (o mesmo do canvas) */
export const DESFAZER_FORUM_MS = 6000;
const ALTURA = () => 150;

type Board = ReturnType<typeof useBoardEstudos>;
type Acao = { cardId: string; tipo: "sub" | "ia" } | null;

export default function ForumEstudos({ B, fala, euId, onVerBoard, onAbrirBoard, onVoltar, rotuloVoltar = "Blueprint" }: {
  B: Board; fala: FalaNoBoard; euId: string | null; onVerBoard: () => void; onAbrirBoard: (id: string | null) => void;
  /** #926 PR 2: o "← Blueprint" mora na barra de cima (antes era um botão solto que cobria o card) */
  onVoltar?: () => void;
  /** #934: "Estudos" (a lista nova) ou "Blueprint" (a Sala de antes) */
  rotuloVoltar?: "Estudos" | "Blueprint";
}) {
  const board = B.board!;
  const leitor = board.papel === "leitor";
  const naVoz = new Set(fala.voz.naVoz), micAberto = new Set(fala.voz.mic);

  // ── apagar com "Desfazer" (o tema e os subcards somem da tela na hora; o servidor só quando o aviso some) ──
  const [apagando, setApagando] = useState<{ ids: string[]; boardId: string; nome: string; subs: number } | null>(null);
  const apagandoRef = useRef(apagando); apagandoRef.current = apagando;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardsRef = useRef(board.cards); cardsRef.current = board.cards;
  const mudarRef = useRef(B.mudar); mudarRef.current = B.mudar;
  const confirmar = useCallback(() => {
    const p = apagandoRef.current; if (!p) return;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    apagandoRef.current = null; setApagando(null);
    if (cardsRef.current !== undefined && B.board?.id !== p.boardId) return;
    // os números dos que ficam não mudam (#901 item 01): grava o que eles mostram agora
    const cs = cardsRef.current, fora = new Set(p.ids), ns = numerosDosCards(cs), tipos = new Set(cs.filter((c) => fora.has(c.id)).map((c) => c.tipo));
    const fixar = cs.filter((c) => !fora.has(c.id) && tipos.has(c.tipo) && c.num === undefined).map((c) => ({ ...c, num: ns.get(c.id)! }));
    mudarRef.current(fixar, p.ids);
  }, [B.board?.id]);
  useEffect(() => () => confirmar(), [confirmar]);
  const apagar = (c: CardEstudo) => {
    if (leitor) return;
    confirmar();
    const ids = subarvore(board.cards, c.id);
    const p = { ids, boardId: board.id, nome: c.titulo?.trim() || ROTULO[c.tipo].toLowerCase(), subs: ids.length - 1 };
    apagandoRef.current = p; setApagando(p);
    timer.current = setTimeout(confirmar, DESFAZER_FORUM_MS);
  };
  const desfazer = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } apagandoRef.current = null; setApagando(null); };

  const escondidos = useMemo(() => new Set(apagando?.ids ?? []), [apagando]);
  const cards = useMemo(() => board.cards.filter((c) => !escondidos.has(c.id)), [board.cards, escondidos]);
  // #926 PR 2: um card vazio e sem subcards não vira tema (antes aparecia "(sem texto)" no topo do feed)
  const temas = useMemo(() => temasDoFeed(cards).filter((t) => !cardVazio(t) || arvoreDoTema(cards, t.id).length > 0), [cards]);

  // ── o 💬 N de cada card ──
  const [contagem, setContagem] = useState<Record<string, number>>({});
  const contar = useCallback(async () => {
    const r = await fetch(`/api/estudos/board/${board.id}/comentarios?contagem=1`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setContagem(((await r.json()) as { contagem: Record<string, number> }).contagem ?? {});
  }, [board.id]);
  useEffect(() => { void contar(); }, [contar]);
  const ouvir = B.ouvir;
  useEffect(() => ouvir("comentario", () => void contar()), [ouvir, contar]);

  // ── criar ──
  const criarTema = (tipo: TipoCard, titulo: string, corpo: string) => {
    if (leitor) return;
    const lugar = lugarLivre(board.cards, 0, 0, { w: LARGURA[tipo] }, ALTURA);
    const c: CardEstudo = { id: novoIdCard(tipo), tipo, ...lugar, w: LARGURA[tipo], num: proximoNum(board.cards, tipo), em: Date.now(), autor: euId ?? undefined, titulo: titulo.trim().slice(0, 200) || undefined, corpo: corpo.trim() || undefined };
    B.mudar([c]);
  };
  const criarSub = (pai: CardEstudo, titulo: string, corpo: string) => {
    if (leitor) return;
    const pos = posicaoDoFilho(pai, filhosDe(board.cards, pai.id), "nota", ALTURA);
    B.mudar([{ id: novoIdCard("nota"), tipo: "nota", ...pos, pai: pai.id, num: proximoNum(board.cards, "nota"), em: Date.now(), autor: euId ?? undefined, titulo: titulo.trim().slice(0, 200) || undefined, corpo: corpo.trim() || undefined }]);
  };

  // ── estado de cada card ──
  const [acao, setAcao] = useState<Acao>(null);
  const [menuDe, setMenuDe] = useState<string | null>(null);
  // #926 PR 2: o menu do "+" fecha com Esc e clicando fora (antes só clicando no + de novo)
  const menuRef = useRef<HTMLDivElement>(null), menuBotaoRef = useRef<HTMLButtonElement>(null);
  const fecharMenu = useCallback(() => setMenuDe(null), []);
  useFecharFora(menuRef, menuDe !== null, fecharMenu, menuBotaoRef);
  const [comentandoEm, setComentandoEm] = useState<Set<string>>(new Set());
  const [editando, setEditando] = useState<string | null>(null);
  const [video, setVideo] = useState<{ card: CardEstudo; inicial?: { id: string; titulo: string } } | null>(null);
  const [perguntando, setPerguntando] = useState<string | null>(null);
  const [erroCard, setErroCard] = useState<Record<string, string>>({});
  const alternarComentarios = (id: string) => setComentandoEm((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const perguntar = async (c: CardEstudo, pergunta: string) => {
    setPerguntando(c.id); setErroCard((e) => { const n = { ...e }; delete n[c.id]; return n; });
    const erro = await B.conversar(c.id, pergunta);
    setPerguntando(null);
    if (erro) setErroCard((e) => ({ ...e, [c.id]: erro })); else setAcao(null);
  };
  const gerar = async (c: CardEstudo, a: "percurso" | "resposta") => {
    const erro = await B.gerar(c.id, a);
    if (erro) setErroCard((e) => ({ ...e, [c.id]: erro }));
  };
  const nomeDe = (id?: string) => (!id ? null : id === euId ? "Você" : B.presentes.find((p) => p.id === id)?.nome ?? null);

  // uma FUNÇÃO (não um componente): um componente declarado aqui dentro remontaria a cada render e perderia o que a
  // pessoa está digitando
  const desenharCard = (c: CardEstudo, nivel: number) => {
    const n = contagem[c.id] ?? 0, autor = nomeDe(c.autor);
    return (
      <article data-forum-card={c.id} data-nivel={nivel} aria-label={`${ROTULO[c.tipo]}${c.titulo ? `: ${c.titulo}` : ""}`}
        className={`relative rounded-xl border bg-white/95 dark:bg-[#03182d]/95 px-4 py-3 text-slate-900 dark:text-sky-50 shadow-[0_10px_30px_-18px_rgba(0,0,0,.8)] ${nivel === 0 ? "border-2" : ""}`}
        style={{ borderColor: alfa(COR[c.tipo], nivel === 0 ? 67 : 40), borderStyle: c.tipo === "especulacao" ? "dashed" : "solid" }}>
        {/* #926 PR 2: sem o código (E-02, P-17…) e numa linha só, também no celular: o nome longo encurta com "…" */}
        <div className="mb-1.5 flex min-w-0 items-center gap-2 whitespace-nowrap font-mono text-[11.5px] tracking-[0.14em]" style={{ color: COR[c.tipo] }}>
          <span className="shrink-0">{ROTULO[c.tipo]}</span>
          {autor && <span className="min-w-0 truncate font-sans text-[11.5px] tracking-normal text-slate-600 dark:text-sky-200/60">por {autor}</span>}
          <span className="h-px min-w-[12px] flex-1" style={{ background: alfa(COR[c.tipo], 27) }} />
          {!leitor && editando !== c.id && <button type="button" aria-label="Editar" title="Editar" onClick={() => setEditando(c.id)} className="rounded p-1 opacity-70 hover:opacity-100"><Pencil size={13} aria-hidden /></button>}
          {!leitor && <button type="button" aria-label={nivel === 0 ? "Apagar tema" : "Apagar"} title="Apagar" onClick={() => apagar(c)} className="rounded p-1 opacity-70 hover:opacity-100"><Trash2 size={13} aria-hidden /></button>}
        </div>

        {editando === c.id ? (
          <Escrever inicialTitulo={c.titulo ?? ""} inicialCorpo={c.corpo ?? ""} rotulo="Salvar" onCancelar={() => setEditando(null)}
            onEnviar={(t, b) => { setEditando(null); B.mudar([{ ...c, titulo: t.trim() || undefined, corpo: b.trim() || undefined }]); }} />
        ) : (<>
          {c.titulo && <h3 className={`font-semibold tracking-tight ${nivel === 0 ? "text-[19px]" : "text-[15px]"}`}>{c.titulo}</h3>}
          {c.corpo && <p className="mt-1 whitespace-pre-wrap text-[13.5px] leading-relaxed text-slate-800 dark:text-sky-50/85">{c.corpo}</p>}
          {!c.titulo && !c.corpo && c.tipo !== "video" && <p className="italic text-slate-600 dark:text-sky-100/60">(sem texto)</p>}
        </>)}

        {c.tipo === "video" && c.video && (
          <button type="button" onClick={() => setVideo({ card: board.cards.find((k) => k.id === c.pai) ?? c, inicial: { id: c.video!.id, titulo: c.video!.titulo } })}
            className="mt-2 flex w-full items-center gap-3 rounded-lg border border-rose-600/30 dark:border-rose-200/25 p-2 text-left hover:bg-rose-500/5 dark:hover:bg-rose-200/5" aria-label={`Assistir: ${c.video.titulo}`}>
            <span className="relative shrink-0"><img src={`https://i.ytimg.com/vi/${c.video.id}/hqdefault.jpg`} alt="" className="h-16 w-28 rounded-md object-cover" /><Play size={20} aria-hidden className="absolute inset-0 m-auto text-white drop-shadow" /></span>
            <span className="min-w-0 text-[13px]"><span className="line-clamp-2">{c.video.titulo}</span>{c.video.canal && <span className="block text-[11.5px] text-slate-600 dark:text-sky-200/60">{c.video.canal}</span>}</span>
          </button>
        )}
        {c.fontes?.length ? <ul className="mt-2 space-y-1 border-t border-emerald-700/20 dark:border-emerald-200/20 pt-2 text-[12px] text-emerald-800 dark:text-emerald-100/90">{c.fontes.map((f, k) => <li key={k}>✓ {f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer" className="underline decoration-dotted">{f.titulo}</a> : f.titulo}{f.ano ? ` (${f.ano})` : ""}</li>)}</ul> : null}

        {B.gerando[c.id] && <p role="status" className="mt-2 font-mono text-[12px] text-slate-700 dark:text-sky-200/85"><span className="inline-block animate-pulse">▮</span> {B.gerando[c.id] === "percurso" ? "traçando o percurso…" : "buscando na literatura e conferindo as citações…"}</p>}
        {perguntando === c.id && <p role="status" className="mt-2 font-mono text-[12px] text-slate-700 dark:text-sky-200/85"><span className="inline-block animate-pulse">▮</span> a IA está respondendo…</p>}
        {erroCard[c.id] && <p role="alert" className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 dark:bg-[#211e1a] px-2.5 py-1.5 text-[12.5px] text-amber-900 dark:text-amber-50"><span className="flex-1">{erroCard[c.id]}</span><button type="button" aria-label="Fechar aviso" onClick={() => setErroCard((e) => { const k = { ...e }; delete k[c.id]; return k; })}><X size={13} aria-hidden /></button></p>}

        {/* as ações do card */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <div className="relative" ref={menuDe === c.id ? menuRef : undefined}>
            <button type="button" ref={menuDe === c.id ? menuBotaoRef : undefined} aria-label="Acrescentar" aria-expanded={menuDe === c.id} title="Acrescentar" onClick={() => setMenuDe(menuDe === c.id ? null : c.id)}
              className="grid h-8 w-8 place-items-center rounded-full border border-cyan-600/60 dark:border-cyan-300/60 text-cyan-900 dark:text-cyan-100 hover:bg-cyan-600/10 dark:hover:bg-cyan-300/10"><Plus size={16} aria-hidden /></button>
            {menuDe === c.id && (
              <div role="menu" className="absolute left-0 top-full z-[60] mt-1 w-56 overflow-hidden rounded-xl border border-sky-900/20 dark:border-sky-300/30 bg-white dark:bg-[#03182d] text-[13px] shadow-2xl">
                {!leitor && <button role="menuitem" type="button" onClick={() => { setMenuDe(null); setAcao({ cardId: c.id, tipo: "sub" }); }} className="block w-full px-3 py-2 text-left hover:bg-sky-900/5 dark:hover:bg-sky-300/10">Subtópico</button>}
                {!leitor && <button role="menuitem" type="button" onClick={() => { setMenuDe(null); setAcao({ cardId: c.id, tipo: "ia" }); }} className="block w-full px-3 py-2 text-left hover:bg-sky-900/5 dark:hover:bg-sky-300/10">Perguntar à IA</button>}
                <button role="menuitem" type="button" onClick={() => { setMenuDe(null); setVideo({ card: c }); }} className="block w-full px-3 py-2 text-left hover:bg-sky-900/5 dark:hover:bg-sky-300/10">Vídeo de referência</button>
              </div>
            )}
          </div>
          <button type="button" onClick={() => alternarComentarios(c.id)} aria-expanded={comentandoEm.has(c.id)} aria-label={`Comentários (${n})`}
            className="flex h-8 items-center gap-1 rounded-full border border-sky-900/25 dark:border-sky-300/35 px-2.5 text-[12px] hover:bg-sky-900/5 dark:hover:bg-sky-300/10"><MessageCircle size={14} aria-hidden /> {n || "Comentar"}</button>
          {!leitor && c.tipo === "estudo" && !B.gerando[c.id] && <button type="button" onClick={() => void gerar(c, "percurso")} className="h-8 rounded-full border border-amber-600/50 dark:border-amber-300/60 px-2.5 text-[12px] text-amber-900 dark:text-amber-100 hover:bg-amber-500/10 dark:hover:bg-amber-300/10">Gerar percurso</button>}
          {!leitor && (c.tipo === "estudo" || c.tipo === "percurso" || c.tipo === "pergunta") && !B.gerando[c.id] && <button type="button" onClick={() => void gerar(c, "resposta")} className="h-8 rounded-full border border-sky-900/25 dark:border-sky-300/35 px-2.5 text-[12px] hover:bg-sky-900/5 dark:hover:bg-sky-300/10">Resposta certeira</button>}
        </div>

        {acao?.cardId === c.id && acao.tipo === "sub" && (
          <div className="mt-2"><Escrever rotulo="Criar subtópico" placeholderTitulo="Subtópico" onCancelar={() => setAcao(null)} onEnviar={(t, b) => { criarSub(c, t, b); setAcao(null); }} /></div>
        )}
        {acao?.cardId === c.id && acao.tipo === "ia" && perguntando !== c.id && (
          <div className="mt-2"><Escrever rotulo="Perguntar" soTitulo placeholderTitulo="O que você quer perguntar à IA sobre isto?" onCancelar={() => setAcao(null)} onEnviar={(t) => void perguntar(c, t)} /></div>
        )}
        {comentandoEm.has(c.id) && <ComentariosDoCard boardId={board.id} cardId={c.id} euId={euId} dono={board.papel === "dono"} ouvir={B.ouvir} />}
      </article>
    );
  };

  return (
    <div data-forum className="z-tema relative flex h-full w-full flex-col overflow-hidden" style={{ background: AZUL, fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif" }}>
      {/* a barra de cima: o seletor de boards, Compartilhar, "Ver como board", quem está aqui (com o balão de fala) */}
      {/* #947 PR 2: no celular deitado a barra fica fina como a do estudo aberto (44 px; botões de 32 px de toque) */}
      <div data-barra-forum="" className="z-[94] flex min-h-[60px] flex-wrap items-center gap-2 border-b border-sky-900/15 dark:border-sky-300/20 bg-white/95 dark:bg-[#03182d]/95 px-3 py-2 text-[12px] text-slate-800 dark:text-sky-100 sm:px-4 [@media(max-height:500px)_and_(pointer:coarse)]:min-h-[44px] [@media(max-height:500px)_and_(pointer:coarse)]:py-1">
        {onVoltar && <button type="button" onClick={() => { confirmar(); onVoltar(); }} aria-label={rotuloVoltar === "Estudos" ? "Voltar aos estudos" : "Voltar ao blueprint"} className="board-tool"><ArrowLeft size={14} aria-hidden /> <span className="max-sm:hidden">{rotuloVoltar}</span></button>}
        <SeletorBoards board={board} compartilhados={B.compartilhados} presentes={B.presentes} onAbrir={(id) => { confirmar(); onAbrirBoard(id); }} />
        <ConvitesBoard boardId={board.id} dono={board.papel === "dono"} gerarLink={board.papel === "dono" ? () => B.convidar("leitor") : undefined} />
        <button type="button" onClick={() => { confirmar(); onVerBoard(); }} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[9px] border border-sky-900/25 dark:border-sky-300/35 bg-sky-50 dark:bg-[rgba(12,55,81,.55)] px-2.5 text-slate-800 dark:text-[#dff7ff] hover:bg-cyan-600/10 dark:hover:bg-[rgba(37,135,166,.24)]"><LayoutGrid size={14} aria-hidden /> Ver como board</button>
        <div className="ml-auto flex items-center gap-2">
          {leitor && <span className="text-amber-800 dark:text-amber-200">Só leitura</span>}
          <span role="status" className="text-slate-700 dark:text-sky-200/80">{B.erroSalvar ? "Não salvo" : B.salvando || B.pendente ? "Salvando…" : "Salvo"}</span>
          <div className="flex -space-x-2" aria-label="Pessoas presentes">{B.presentes.map((p) => {
            const eu = p.id === euId, noAudio = eu ? fala.euNaVoz : naVoz.has(p.id), falando = eu ? fala.meuMic : micAberto.has(p.id);
            return (
              <div key={p.id} className="relative" aria-label={`${p.nome}${noAudio ? ", no áudio" : ""}${falando ? ", microfone aberto" : ""}`}>
                <div title={p.nome} className={`h-8 w-8 overflow-hidden rounded-full border-2 bg-sky-900 text-center text-xs leading-7 text-white ${falando ? "board-falando" : ""}`} style={{ borderColor: falando ? "#34d399" : p.cor }}>
                  {p.imagem ? <img src={p.imagem} alt={p.nome} className="h-full w-full object-cover" /> : p.nome.slice(0, 1).toUpperCase()}
                </div>
                {noAudio && <Headphones aria-hidden size={14} className="absolute -right-1 -top-1 rounded-full bg-white dark:bg-[#03182d] p-0.5 text-cyan-800 dark:text-cyan-200" />}
                {fala.baloes[p.id] && <BalaoDeFala texto={fala.baloes[p.id]!.texto} lado="baixo" />}
              </div>
            );
          })}</div>
        </div>
      </div>

      {/* o FEED */}
      {/* #926 PR 2: o feed no MEIO da tela (antes começava depois da barra de falar e sobrava um vazio à esquerda).
          A barra de falar ficou estreita (260 px) e só aparece aberta a partir de 1360 px; abaixo disso vira o
          botão "Conversa", que não cobre os cards */}
      <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-8 pt-5 min-[1360px]:pb-28">
        <div className="mx-auto w-full max-w-[640px] space-y-6">
          {!leitor && (
            <section aria-label="Novo tema" className="rounded-xl border border-dashed border-cyan-600/50 dark:border-cyan-300/40 bg-white/70 dark:bg-[#03182d]/70 p-3">
              <NovoTema onCriar={criarTema} />
            </section>
          )}
          {!temas.length && <p className="py-10 text-center text-[14px] text-slate-600 dark:text-sky-200/70">{leitor ? "Ainda não há temas neste fórum." : "Nenhum tema ainda. Crie o primeiro aí em cima."}</p>}
          {temas.map((t) => {
            const subs = arvoreDoTema(cards, t.id);
            return (
              <div key={t.id} data-tema={t.id}>
                {desenharCard(t, 0)}
                {subs.length > 0 && (
                  <div className="relative ml-5 mt-2 space-y-2 border-l-2 pl-4" style={{ borderColor: alfa(COR[t.tipo], 27) }}>
                    {subs.map(({ card, nivel }) => (
                      <div key={card.id} style={{ marginLeft: `${Math.min(nivel - 1, 4) * 22}px` }} className="relative">
                        <span aria-hidden className="absolute -left-4 top-5 h-px w-4" style={{ background: alfa(COR[card.tipo], 40) }} />
                        {desenharCard(card, nivel)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {B.erroSalvar && <div role="alert" className="absolute right-3 top-20 z-[90] max-w-[280px] rounded-lg border border-amber-600/40 dark:border-amber-300/40 bg-amber-50 dark:bg-[#211e1a] px-3 py-2 text-xs text-amber-900 dark:text-amber-100">{B.erroSalvar} <button type="button" className="underline" onClick={() => void B.tentarSalvar()}>Tentar salvar</button></div>}
      {apagando && (
        <div role="status" className="absolute bottom-24 left-1/2 z-[96] flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-4 rounded-lg border border-amber-600/60 dark:border-amber-300/70 bg-white dark:bg-[#0d3156] px-4 py-2.5 text-[13px] text-slate-900 dark:text-sky-50 shadow-xl">
          <span className="truncate">{apagando.subs ? `“${apagando.nome}” apagado com ${apagando.subs} subcard${apagando.subs > 1 ? "s" : ""}` : `“${apagando.nome}” apagado`}</span>
          <button type="button" onClick={desfazer} className="shrink-0 rounded-md px-2 py-1 font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-500/10 dark:hover:bg-amber-300/10">Desfazer</button>
        </div>
      )}
      {/* #936: abaixo de 1360 px a "Conversa" mora numa faixa própria no pé da tela — antes flutuava por cima do texto dos
          temas. A partir de 1360 px a barra fica aberta no canto, como antes (a faixa some) */}
      <div className="relative h-16 shrink-0 border-t border-sky-900/15 dark:border-sky-300/20 bg-white dark:bg-[#03182d] min-[1360px]:static min-[1360px]:h-0 min-[1360px]:border-0">
        <ConversaDoBoard fala={fala} euId={euId} lugar="forum" />
      </div>
      {video && <ModalVideo boardId={board.id} card={video.card} inicial={video.inicial} podeFixar={!leitor} onFechar={() => setVideo(null)} onFixou={(nb) => B.receber(nb as unknown as BoardCliente)} />}
      <style>{`${CSS_BARRA_BOARD}${CSS_BARRA_FORUM_DEITADO}@keyframes board-pulso{0%,100%{box-shadow:0 0 0 2px #34d399}50%{box-shadow:0 0 0 5px rgba(52,211,153,.35)}}.board-falando{animation:board-pulso 1.2s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.board-falando{animation:none}}`}</style>
    </div>
  );
}

/** "+ Novo tema": o tipo (Estudo, com percurso e resposta certeira · Pergunta · Nota), o título e o texto */
function NovoTema({ onCriar }: { onCriar: (tipo: TipoCard, titulo: string, corpo: string) => void }) {
  const [tipo, setTipo] = useState<TipoCard>("estudo");
  const [aberto, setAberto] = useState(false);
  if (!aberto) return <button type="button" onClick={() => setAberto(true)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[14px] text-slate-700 dark:text-sky-100/85 hover:bg-sky-900/5 dark:hover:bg-sky-300/5"><Plus size={16} aria-hidden /> Novo tema</button>;
  return (
    <div>
      <div role="radiogroup" aria-label="Tipo do tema" className="mb-2 flex flex-wrap gap-1.5">
        {([["estudo", "Estudo"], ["pergunta", "Pergunta"], ["nota", "Nota"]] as const).map(([t, nome]) => (
          <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => setTipo(t)}
            className={`h-8 rounded-full border px-3 text-[12.5px] ${tipo === t ? "border-cyan-600 dark:border-cyan-300 bg-cyan-600/15 dark:bg-cyan-700/40 text-slate-900 dark:text-white" : "border-sky-900/25 dark:border-sky-300/35 text-slate-700 dark:text-sky-100/85"}`}>{nome}</button>
        ))}
      </div>
      <Escrever rotulo="Publicar" placeholderTitulo="Título do tema" onCancelar={() => setAberto(false)} onEnviar={(t, b) => { onCriar(tipo, t, b); setAberto(false); }} />
    </div>
  );
}

/** o campo de escrever do fórum: título (e texto), Enter no título envia, Esc cancela */
function Escrever({ inicialTitulo = "", inicialCorpo = "", rotulo, placeholderTitulo = "Título", soTitulo, onEnviar, onCancelar }: {
  inicialTitulo?: string; inicialCorpo?: string; rotulo: string; placeholderTitulo?: string; soTitulo?: boolean;
  onEnviar: (titulo: string, corpo: string) => void; onCancelar: () => void;
}) {
  const [t, setT] = useState(inicialTitulo), [b, setB] = useState(inicialCorpo);
  const ok = !!(t.trim() || b.trim());
  return (
    <form className="space-y-1.5" onSubmit={(e) => { e.preventDefault(); if (ok) onEnviar(t, b); }} onKeyDown={(e) => { if (e.key === "Escape") onCancelar(); }}>
      <input autoFocus value={t} onChange={(e) => setT(e.target.value)} maxLength={soTitulo ? 1000 : 200} aria-label={placeholderTitulo} placeholder={placeholderTitulo}
        className="h-9 w-full rounded-lg border border-sky-900/25 dark:border-sky-300/35 bg-white dark:bg-black/20 px-3 text-[13.5px] text-slate-900 dark:text-white outline-none placeholder:text-slate-500 dark:placeholder:text-sky-200/50 focus:border-cyan-600 dark:focus:border-cyan-300" />
      {!soTitulo && <textarea value={b} onChange={(e) => setB(e.target.value)} rows={3} maxLength={6000} aria-label="Texto" placeholder="Escreva aqui (opcional)…"
        className="w-full resize-y rounded-lg border border-sky-900/25 dark:border-sky-300/35 bg-white dark:bg-black/20 px-3 py-2 text-[13px] text-slate-900 dark:text-white outline-none placeholder:text-slate-500 dark:placeholder:text-sky-200/50 focus:border-cyan-600 dark:focus:border-cyan-300" />}
      <div className="flex gap-1.5">
        <button type="submit" disabled={!ok} className="h-8 rounded-full border border-cyan-600/80 dark:border-cyan-300/80 bg-cyan-600/15 dark:bg-cyan-700/40 px-3 text-[12.5px] font-semibold text-slate-900 dark:text-white disabled:opacity-40">{rotulo}</button>
        <button type="button" onClick={onCancelar} className="h-8 rounded-full px-3 text-[12.5px] text-slate-700 dark:text-sky-200/80">Cancelar</button>
      </div>
    </form>
  );
}
