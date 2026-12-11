"use client";
/**
 * BoardEstudos — MEUS ESTUDOS como BOARD (lib/estudos/board): o canvas onde os cards são colados e arrastados, com
 * mais de uma pessoa ao mesmo tempo (os avatares de quem está aqui e os cursores dos outros). A estética é de
 * BLUEPRINT: papel azul técnico com a grade, traço branco/ciano, carimbos de prancha (ESTUDO · E-01).
 * As RAMIFICAÇÕES crescem da DIREITA pra ESQUERDA, quase em 3D: cada nível é um plano um pouco mais fundo (inclina e
 * escurece), e a linha técnica liga o lado esquerdo do pai ao direito do filho; as ESPECULAÇÕES são cards menores e
 * tracejados. O card de ESTUDO traz a PROFUNDIDADE, o "Gerar percurso" (o percursor) e a "Resposta certeira" (a
 * literatura, com cada citação conferida) — lib/estudos/harness.
 * Arrastar o fundo = mover; roda = zoom; duplo clique num card = editar.
 * FALAR (05/12, pedido do dono): quem está no board conversa por mensagem — vira BALÃO no cursor e no rosto de quem
 * falou, e fica no histórico — e por VOZ ao vivo (useFalaNoBoard + ConversaDoBoard, canto de baixo à esquerda).
 * FÓRUM (06/12, FORUM_ESTUDOS): o board compartilhado abre como FEED de fórum sobre os mesmos cards (ForumEstudos);
 * "Ver como board" mostra este canvas e "Ver como fórum" volta — docs/FORUM_ESTUDOS.md.
 */
import { forwardRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { ArrowLeft, BookOpen, FileText, MessagesSquare, Headphones, HelpCircle, Maximize2, Minus, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { etapasDoCard } from "@/lib/estudos/progresso";
import { LARGURA, filhosDe, lugarLivre, passosDoGuia, novoIdCard, numerosDosCards, posicaoDoFilho, profundidade, proximoNum, type CardEstudo, type TipoCard } from "@/lib/estudos/board";
import { useBoardEstudos } from "./useBoardEstudos";
import BlueprintEstudo from "./BlueprintEstudo";
import ConvitesBoard, { deslocamentoDentroDoBoard } from "./ConvitesBoard";
import SeletorBoards from "./SeletorBoards";
import { useFalaNoBoard } from "./useFalaNoBoard";
import ConversaDoBoard, { BalaoDeFala } from "./ConversaDoBoard";
import { useFecharFora } from "./fecharFora";
import { COR, CSS_BARRA_BOARD, ROTULO, SOBRE_AMBAR, ZB, alfa } from "./estiloCards";
import ForumEstudos from "./ForumEstudos";

const AZUL = ZB.azul, LINHA = ZB.linha, LINHA_FRACA = ZB.linhaFraca, TINTA = ZB.tinta;
const ALTURA_PADRAO = 150;
/** quanto tempo o "Desfazer" fica na tela depois de apagar um card (só então o card sai do servidor) */
export const DESFAZER_MS = 6000;

export default function BoardEstudos({ boardInicialId, convite, onVoltar, rotuloVoltar = "Blueprint" }: {
  boardInicialId?: string | null; convite?: string | null;
  /** #926 PR 2: o "← Blueprint" na barra de cima (no board e no fórum), no lugar do botão solto que cobria o zoom e os cards */
  onVoltar?: () => void;
  /** #934: para onde o "←" volta — "Estudos" (a lista nova) ou "Blueprint" (a Sala de antes) */
  rotuloVoltar?: "Estudos" | "Blueprint";
}) {
  const { data: sessao } = useSession();
  const euId = (sessao?.user as { id?: string } | undefined)?.id ?? null;
  const B = useBoardEstudos({ boardId: boardInicialId, convite, euId });
  // conversa (balões) e voz de quem está no board
  const fala = useFalaNoBoard({ boardId: B.board?.id ?? null, euId, euNome: (sessao?.user?.name as string | undefined) ?? "Você" });
  const naVoz = new Set(fala.voz.naVoz), micAberto = new Set(fala.voz.mic);
  const { board } = B;
  const leitor = board?.papel === "leitor";
  // FÓRUM (FORUM_ESTUDOS, 06/12): o board compartilhado abre como feed; "Ver como board" volta ao canvas (por board)
  const [visao, setVisao] = useState<"forum" | "board">("forum");
  useEffect(() => {
    if (!board?.id) return;
    try { setVisao(localStorage.getItem(`forum-visao:${board.id}`) === "board" ? "board" : "forum"); } catch { setVisao("forum"); }
  }, [board?.id]);
  const mudarVisao = (v: "forum" | "board") => { setVisao(v); try { if (board) localStorage.setItem(`forum-visao:${board.id}`, v); } catch { /* sem localStorage */ } };

  // ── câmera (pan + zoom) ──
  const [cam, setCam] = useState({ x: 0, y: 0, z: 0.85 });
  const raiz = useRef<HTMLDivElement>(null);
  const centrou = useRef<string | null>(null);
  const barraRef = useRef<HTMLDivElement>(null);
  /** põe os cards na tela (ao abrir o board e no botão "Ver tudo", #901 item 03) */
  const enquadrar = useCallback((cs: readonly CardEstudo[]) => {
    if (!raiz.current) return;
    setCam(camAoAbrir(cs, raiz.current.getBoundingClientRect().width));
  }, []);
  /** a pessoa já mexeu na câmera (arrastou, deu zoom): daí em diante a tela não reenquadra sozinha */
  const mexeu = useRef(false);
  // #936: com o fórum na tela, a área do board (raiz) nem existe — o enquadrar saía cedo e, ao trocar para o board, a
  // câmera ficava no padrão (85%, cards cortados). Os efeitos rodam de novo quando o board aparece.
  const boardNaTela = !(B.forum && visao === "forum");
  // #947: antes da tela pintar (layout effect) — com o efeito comum o board aparecia um instante em 85% e depois pulava
  useLayoutEffect(() => {   // ao abrir um board: enquadra os cards
    if (!board || centrou.current === board.id || !raiz.current) return;
    centrou.current = board.id; mexeu.current = false;
    enquadrar(board.cards);
  }, [board, enquadrar, boardNaTela]);
  // #926 PR 2: no celular o board abria com o card cortado na borda esquerda — a área ainda estava abrindo (estreita)
  // quando a câmera foi calculada. Enquanto a pessoa não mexe, a câmera acompanha o tamanho final da área.
  const cardsAgora = useRef(board?.cards); cardsAgora.current = board?.cards;
  const larguraVista = useRef(0);
  useEffect(() => {
    const el = raiz.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const w = el.getBoundingClientRect().width;
      if (Math.abs(w - larguraVista.current) < 2) return;
      larguraVista.current = w;
      if (!mexeu.current && cardsAgora.current) enquadrar(cardsAgora.current);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [enquadrar, board?.id, boardNaTela]);
  const paraBoard = useCallback((cx: number, cy: number) => { const r = raiz.current!.getBoundingClientRect(); return { x: (cx - r.left - cam.x) / cam.z, y: (cy - r.top - cam.y) / cam.z }; }, [cam]);

  // as alturas medidas (pro leque das ramificações e pras linhas)
  const [alturas, setAlturas] = useState<Record<string, number>>({});
  const alturaDe = useCallback((c: CardEstudo) => alturas[c.id] ?? ALTURA_PADRAO, [alturas]);
  const medir = useCallback((id: string, el: HTMLDivElement | null) => { if (!el) return; const h = el.offsetHeight; setAlturas((a) => (Math.abs((a[id] ?? 0) - h) > 1 ? { ...a, [id]: h } : a)); }, []);
  /** "Ver tudo" (#901 item 03): todos os cards cabem na tela, na largura e na altura, em qualquer tela */
  const verTudo = () => {
    const cs = board?.cards ?? [];
    if (!raiz.current || !cs.length) { enquadrar(cs); return; }
    // a barra de cima quebra em 2 linhas em tela estreita: mede a altura dela em vez de supor (revisão do #903)
    // margem embaixo (#909 item 8) para os cards nunca ficarem sob a barra de zoom/legenda
    const r = raiz.current.getBoundingClientRect(), topo = (barraRef.current?.offsetHeight ?? 60) + 16, base = 76;
    const x0 = Math.min(...cs.map((c) => c.x)), x1 = Math.max(...cs.map((c) => c.x + c.w));
    const y0 = Math.min(...cs.map((c) => c.y)), y1 = Math.max(...cs.map((c) => c.y + alturaDe(c)));
    // #926 PR 2: o "Ver tudo" para em ZOOM_MIN_VER_TUDO (40%). Antes ia até 5% para caber tudo, e num board cheio os
    // cards viravam riscos (11% no teste). Se não couber, mostra o começo do board (em cima, à esquerda) e o resto se
    // vê arrastando.
    const zCabe = Math.min(1, (r.width - 48) / Math.max(1, x1 - x0), (r.height - topo - base) / Math.max(1, y1 - y0));
    const z = Math.max(ZOOM_MIN_VER_TUDO, zCabe);
    const cabeX = (x1 - x0) * z <= r.width - 48, cabeY = (y1 - y0) * z <= r.height - topo - base;
    mexeu.current = true;
    setCam({
      z,
      x: cabeX ? r.width / 2 - ((x0 + x1) / 2) * z : 24 - x0 * z,
      y: cabeY ? topo + (r.height - topo - base) / 2 - ((y0 + y1) / 2) * z : topo - y0 * z,
    });
  };

  // o NÍVEL de cada card (0 = estudo/solto; cada ramificação, +1) — o "fundo" do 3D
  const nivel = useMemo(() => {
    const porId = new Map((board?.cards ?? []).map((c) => [c.id, c] as const)), memo = new Map<string, number>();
    const n = (c: CardEstudo, guarda = 0): number => { if (memo.has(c.id)) return memo.get(c.id)!; const p = c.pai ? porId.get(c.pai) : undefined; const v = p && guarda < 30 ? n(p, guarda + 1) + 1 : 0; memo.set(c.id, v); return v; };
    for (const c of board?.cards ?? []) n(c);
    return memo;
  }, [board?.cards]);

  // ── arrastar (fundo = pan; cabeçalho do card = mover o card) ──
  const arrasto = useRef<{ tipo: "pan" | "card"; id?: string; x0: number; y0: number; ox: number; oy: number } | null>(null);
  const [arrastando, setArrastando] = useState<{ id: string; x: number; y: number } | null>(null);
  const arrastandoRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => { if (e.button !== 0) return; setFocado(null); mexeu.current = true; arrasto.current = { tipo: "pan", x0: e.clientX, y0: e.clientY, ox: cam.x, oy: cam.y }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); };
  const comecarCard = (e: React.PointerEvent, c: CardEstudo) => {
    if (leitor || e.button !== 0) return; e.stopPropagation();
    arrastandoRef.current = null;
    arrasto.current = { tipo: "card", id: c.id, x0: e.clientX, y0: e.clientY, ox: c.x, oy: c.y }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (raiz.current) { const p = paraBoard(e.clientX, e.clientY); B.moverCursor(p.x, p.y); }
    const a = arrasto.current; if (!a) return;
    const dx = e.clientX - a.x0, dy = e.clientY - a.y0;
    if (a.tipo === "pan") setCam((c) => ({ ...c, x: a.ox + dx, y: a.oy + dy }));
    else if (a.id) { const pos = { id: a.id, x: a.ox + dx / cam.z, y: a.oy + dy / cam.z }; arrastandoRef.current = pos; setArrastando(pos); }
  };
  const onPointerUp = () => {
    const a = arrasto.current; arrasto.current = null;
    const pos = arrastandoRef.current;
    if (a?.tipo === "card" && pos && board) { const c = board.cards.find((k) => k.id === pos.id); if (c && (c.x !== pos.x || c.y !== pos.y)) B.mudar([{ ...c, x: Math.round(pos.x), y: Math.round(pos.y) }]); }
    arrastandoRef.current = null; setArrastando(null);
  };
  const onWheel = (e: React.WheelEvent) => {
    mexeu.current = true;
    const r = raiz.current!.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    setCam((c) => { const z = Math.max(0.25, Math.min(2.2, c.z * (e.deltaY > 0 ? 0.9 : 1.1))); return { z, x: mx - ((mx - c.x) / c.z) * z, y: my - ((my - c.y) / c.z) * z }; });
  };
  const zoomCentro = (fator: number) => {
    mexeu.current = true;
    const r = raiz.current?.getBoundingClientRect(); if (!r) return;
    const mx = r.width / 2, my = r.height / 2;
    setCam((c) => { const z = Math.max(0.25, Math.min(2.2, c.z * fator)); return { z, x: mx - ((mx - c.x) / c.z) * z, y: my - ((my - c.y) / c.z) * z }; });
  };
  const posDe = (c: CardEstudo) => (arrastando?.id === c.id ? { x: arrastando.x, y: arrastando.y } : { x: c.x, y: c.y });

  // ── criar / editar / apagar ──
  const [editando, setEditando] = useState<string | null>(null);
  /** o card SELECIONADO (#919 item 4): clicado, tocado ou focado pelo teclado; clicar no fundo tira a seleção */
  const [focado, setFocado] = useState<string | null>(null);
  /** o card com o "⋯ Mais" aberto */
  const [maisDe, setMaisDe] = useState<string | null>(null);
  // o "⋯ Mais" fecha quando a seleção vai para outro card ou o board muda (os boards novos repetem o id "estudo-inicial")
  useEffect(() => { setMaisDe((m) => (m && m === focado ? m : null)); }, [focado]);
  useEffect(() => { setFocado(null); setMaisDe(null); }, [board?.id]);
  // #926 PR 2: o "⋯ Mais" abre POR CIMA (como o +) e fecha com Esc e clicando fora; antes ele crescia o card para baixo,
  // por cima do card de baixo
  const maisRef = useRef<HTMLDivElement>(null), maisBotaoRef = useRef<HTMLButtonElement>(null);
  const fecharMais = useCallback(() => setMaisDe(null), []);
  useFecharFora(maisRef, maisDe !== null, fecharMais, maisBotaoRef);
  const [legendaAberta, setLegendaAberta] = useState(false);
  /** um card novo no centro da tela, ou (#919 item 6) no ponto do duplo clique (`em`, coordenadas da tela) */
  const novo = (tipo: TipoCard, em?: { x: number; y: number }) => {
    if (!board || leitor || !raiz.current) return;
    const r = raiz.current.getBoundingClientRect(), p = em ? paraBoard(em.x, em.y) : paraBoard(r.left + r.width / 2, r.top + r.height / 2);
    // no centro da tela, ou um pouco ao lado se já tem card ali (#901 item 02); com o número fixo do tipo (item 01)
    const lugar = lugarLivre(board.cards, Math.round(p.x - LARGURA[tipo] / 2), Math.round(p.y - 60), { w: LARGURA[tipo] }, alturaDe);
    const c: CardEstudo = { id: novoIdCard(tipo), tipo, ...lugar, w: LARGURA[tipo], num: proximoNum(board.cards, tipo), titulo: tipo === "estudo" ? "Novo estudo" : undefined, corpo: "", autor: euId ?? undefined };
    B.mudar([c]); setEditando(c.id);
  };
  /** uma ramificação nova saindo de `pai` (à esquerda dele) — as especulações e as notas manuais; o percurso e a
   *  resposta certeira geradas vêm na próxima entrega */
  const ramificar = (pai: CardEstudo, tipo: TipoCard) => {
    if (!board || leitor) return;
    const pos = posicaoDoFilho(pai, filhosDe(board.cards, pai.id), tipo, alturaDe);
    const c: CardEstudo = { id: novoIdCard(tipo), tipo, ...pos, num: proximoNum(board.cards, tipo), pai: pai.id, corpo: "", autor: euId ?? undefined };
    B.mudar([c]); setEditando(c.id);
  };
  // o erro do gerar FICA no card até a pessoa tentar de novo ou fechar (#901 item 04): sumir sozinho em 6 s fazia
  // quem olhou para o lado nunca saber que falhou
  const [erroCard, setErroCard] = useState<Record<string, { msg: string; acao: "percurso" | "resposta" }>>({});
  const [blueprint, setBlueprint] = useState<string | null>(null);
  const fecharErro = (id: string) => setErroCard((e) => { const n = { ...e }; delete n[id]; return n; });
  const gerar = async (c: CardEstudo, acao: "percurso" | "resposta") => {
    fecharErro(c.id);
    const erro = await B.gerar(c.id, acao);
    if (erro) setErroCard((e) => ({ ...e, [c.id]: { msg: erro, acao } }));
  };
  const salvarTexto = (c: CardEstudo, titulo: string, corpo: string) => { setEditando(null); if ((c.titulo ?? "") !== titulo || (c.corpo ?? "") !== corpo) B.mudar([{ ...c, titulo: titulo.trim() || undefined, corpo: corpo.trim() || undefined }]); };

  // ── apagar com "Desfazer" ──
  // O card some da tela na hora, mas só é apagado no servidor quando o "Desfazer" some (DESFAZER_MS). Assim desfazer
  // não precisa recriar nada: os SELOS (que o servidor não aceita do navegador) e o `pai` dos filhos ficam intactos.
  const [apagando, setApagando] = useState<{ id: string; boardId: string; nome: string } | null>(null);
  const apagandoRef = useRef(apagando); apagandoRef.current = apagando;
  const timerApagar = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mudarRef = useRef(B.mudar); mudarRef.current = B.mudar;
  const boardIdRef = useRef(board?.id); boardIdRef.current = board?.id;
  const cardsRef = useRef(board?.cards); cardsRef.current = board?.cards;
  /** apaga de vez o card que estava esperando (no board em que ele foi apagado) */
  const confirmarApagar = useCallback(() => {
    const p = apagandoRef.current; if (!p) return;
    if (timerApagar.current) { clearTimeout(timerApagar.current); timerApagar.current = null; }
    apagandoRef.current = null; setApagando(null);
    if (boardIdRef.current !== p.boardId) return;
    // #901 item 01 (revisão do #903): os cards antigos não têm `num` e o número deles sai da posição na lista — apagar um
    // mudaria o dos outros. Então, junto com o apagar, grava o número que os do MESMO tipo estão mostrando agora.
    const cs = cardsRef.current ?? [], alvo = cs.find((c) => c.id === p.id), ns = numerosDosCards(cs);
    const fixar = alvo ? cs.filter((c) => c.tipo === alvo.tipo && c.id !== p.id && c.num === undefined).map((c) => ({ ...c, num: ns.get(c.id)! })) : [];
    mudarRef.current(fixar, [p.id]);
  }, []);
  const apagar = (c: CardEstudo) => {
    if (!board || leitor) return;
    confirmarApagar(); // um segundo apagar confirma o primeiro
    const p = { id: c.id, boardId: board.id, nome: c.titulo?.trim() || ROTULO[c.tipo].toLowerCase() };
    apagandoRef.current = p; setApagando(p);
    if (editando === c.id) setEditando(null);
    timerApagar.current = setTimeout(confirmarApagar, DESFAZER_MS);
  };
  const desfazer = () => {
    if (timerApagar.current) { clearTimeout(timerApagar.current); timerApagar.current = null; }
    apagandoRef.current = null; setApagando(null);
  };
  // sair da tela (ou trocar de board) não pode deixar o apagar pela metade
  useEffect(() => () => confirmarApagar(), [confirmarApagar]);
  const abrirBoard = (id: string | null) => { confirmarApagar(); centrou.current = null; B.abrir(id); };

  // ── #919 item 6: duplo clique num lugar VAZIO cria uma Nota ali, já em edição (só quem pode editar) ──
  const mundo = useRef<HTMLDivElement>(null);
  const duploCliqueNoFundo = (e: React.MouseEvent) => {
    // só o fundo: a área do board ou o "mundo" (cards, barra, zoom e janelas são outros elementos)
    if (leitor || !board || (e.target !== raiz.current && e.target !== mundo.current)) return;
    novo("nota", { x: e.clientX, y: e.clientY });
  };

  // ── #919 item 5b: a área do board nunca rola ──
  // Ao focar um campo perto do pé da tela, o navegador rolava a área (que é overflow-hidden): a barra de cima sumia e
  // não dava para voltar. Agora a área volta ao lugar na hora, e é a CÂMERA que traz o card em edição para a tela.
  const naoRolar = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop || el.scrollLeft) { el.scrollTop = 0; el.scrollLeft = 0; }
  };
  useEffect(() => {
    if (!editando || !raiz.current) return;
    const quadro = requestAnimationFrame(() => {
      const el = Array.from(raiz.current?.querySelectorAll<HTMLElement>("[data-card]") ?? []).find((x) => x.dataset.card === editando);
      if (!el || !raiz.current) return;
      setCam((c) => ({ ...c, y: c.y + deslocarParaVer(el.getBoundingClientRect(), raiz.current!.getBoundingClientRect(), barraRef.current?.offsetHeight ?? 60) }));
    });
    return () => cancelAnimationFrame(quadro);
  }, [editando]);


  if (B.forum && visao === "forum" && board) return <ForumEstudos B={B} fala={fala} euId={euId} onVerBoard={() => mudarVisao("board")} onAbrirBoard={abrirBoard} onVoltar={onVoltar} rotuloVoltar={rotuloVoltar} />;
  if (B.erro && !board) return <div className="z-tema flex h-full items-center justify-center text-sm text-slate-600 dark:text-sky-100/70" style={{ background: AZUL }}>{B.erro}</div>;
  // #947: enquanto o board não chega, só o "Carregando…" — antes a grade vazia (em 85%) piscava antes dos cards (ou do fórum)
  if (!board) return <div role="status" data-board-carregando className="z-tema flex h-full items-center justify-center text-[13px] text-slate-600 dark:text-sky-100/70" style={{ background: AZUL }}>Carregando o board…</div>;
  const cards = (board?.cards ?? []).filter((c) => c.id !== apagando?.id);
  const porId = new Map(cards.map((c) => [c.id, c] as const));
  // #926 PR 2: UM botão âmbar na tela, no tema ATIVO: o estudo (ou a pergunta solta) do card selecionado; sem seleção,
  // o estudo principal. Antes cada passo tinha o seu "Resposta certeira" âmbar (27 na tela num board cheio).
  const ativo = temaAtivo(cards, focado);
  /** mover o card pelo teclado (#901 item 07, WCAG 2.5.7): setas andam 20 (com Shift, 100); Enter edita */
  const teclaCard = (e: React.KeyboardEvent, c: CardEstudo) => {
    if (leitor || e.target !== e.currentTarget) return;
    if (e.key === "Enter") { e.preventDefault(); setEditando(c.id); return; }
    const passo = e.shiftKey ? 100 : 20;
    const d = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] }[e.key];
    if (!d) return;
    e.preventDefault();
    B.mudar([{ ...c, x: Math.round(c.x + d[0]!), y: Math.round(c.y + d[1]!) }]);
  };

  return (
    <div ref={raiz} data-board-raiz className="z-tema relative h-full w-full touch-none select-none overflow-hidden" style={{ background: AZUL, fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif" }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onWheel={onWheel}
      onDoubleClick={duploCliqueNoFundo} onScroll={naoRolar}>
      {/* a GRADE do blueprint (fina a cada 20, forte a cada 100 — acompanha o pan/zoom) */}
      <div className="pointer-events-none absolute inset-0" style={{
        backgroundImage: `linear-gradient(${LINHA_FRACA} 1px, transparent 1px), linear-gradient(90deg, ${LINHA_FRACA} 1px, transparent 1px), linear-gradient(${ZB.grade} 1px, transparent 1px), linear-gradient(90deg, ${ZB.grade} 1px, transparent 1px)`,
        backgroundSize: `${100 * cam.z}px ${100 * cam.z}px, ${100 * cam.z}px ${100 * cam.z}px, ${20 * cam.z}px ${20 * cam.z}px, ${20 * cam.z}px ${20 * cam.z}px`,
        backgroundPosition: `${cam.x}px ${cam.y}px`,
      }} />
      <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse at 60% 40%, transparent 40%, ${ZB.vinheta} 100%)` }} />

      {/* o MUNDO do board */}
      <div ref={mundo} className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})` }}>
        {/* as LINHAS das ramificações (do lado esquerdo do pai ao direito do filho), com a cota técnica */}
        <svg className="pointer-events-none absolute overflow-visible" style={{ left: 0, top: 0, width: 1, height: 1 }}>
          {cards.filter((c) => c.pai && porId.has(c.pai)).map((c) => {
            const p = porId.get(c.pai!)!, pp = posDe(p), cp = posDe(c);
            const x1 = pp.x, y1 = pp.y + Math.min(alturaDe(p), 120) / 2, x2 = cp.x + c.w, y2 = cp.y + Math.min(alturaDe(c), 120) / 2, mx = (x1 + x2) / 2;
            const esp = c.tipo === "especulacao";
            return (
              <g key={`l-${c.id}`}>
                <path d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`} fill="none" stroke={esp ? ZB.esp : LINHA} strokeWidth={esp ? 1.4 : 1.8} strokeDasharray={esp ? "6 6" : undefined} />
                <path d={`M ${x1} ${y1 + 5} C ${mx} ${y1 + 5}, ${mx} ${y2 + 5}, ${x2} ${y2 + 5}`} fill="none" stroke={ZB.sombraLinha} strokeWidth={3} />
                <circle cx={x1} cy={y1} r={3.5} fill={AZUL} stroke={LINHA} strokeWidth={1.5} />
                <path d={`M ${x2 + 1} ${y2} l 8 -4 l 0 8 z`} fill={esp ? ZB.espForte : LINHA} />
              </g>
            );
          })}
        </svg>

        {cards.map((c) => {
          const pos = posDe(c), n = nivel.get(c.id) ?? 0, esp = c.tipo === "especulacao", ed = editando === c.id;
          const prof = c.tipo === "estudo" ? profundidade(cards, c.id) : null;
          return (
            <div key={c.id} ref={(el) => medir(c.id, el)} className="absolute rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300"
              data-card={c.id} role="group" aria-roledescription="card" tabIndex={leitor || ed ? undefined : 0} aria-label={`${ROTULO[c.tipo].toLowerCase()}${c.titulo ? `: ${c.titulo}` : ""}`}
              aria-describedby={leitor || ed ? undefined : "board-dica-teclado"} onFocus={() => setFocado(c.id)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocado((f) => (f === c.id ? null : f)); }} onKeyDown={(e) => teclaCard(e, c)} onPointerDown={(e) => { e.stopPropagation(); setFocado(c.id); if (!ed && !(e.target as HTMLElement).closest("button, a, input, textarea, select")) comecarCard(e, c); }} onDoubleClick={(e) => { if (!leitor && !(e.target as HTMLElement).closest("button, a, input, textarea, select")) setEditando(c.id); }}
              style={{
                left: pos.x, top: pos.y, width: c.w, zIndex: arrastando?.id === c.id ? 60 : ed ? 55 : focado === c.id ? 50 : 10 + n,
              }}>
              <div className="relative rounded-xl text-[13px] leading-relaxed" style={{
                background: esp ? ZB.cardEsp : ZB.card, color: TINTA,
                border: `${c.tipo === "estudo" ? 2 : 1}px ${esp ? "dashed" : "solid"} ${alfa(COR[c.tipo], c.tipo === "estudo" ? 87 : 60)}`,
                boxShadow: c.tipo === "estudo" ? ZB.sombraEstudo : ZB.sombraCard,
                padding: esp ? "12px 14px" : "14px 16px", fontSize: esp ? 12 : 13,
              }}>
                {/* o carimbo (arrasta por aqui) */}
                <div className={`mb-2.5 flex items-center gap-2 font-mono text-[12px] tracking-[0.1em] ${leitor ? "" : "cursor-grab active:cursor-grabbing"}`} style={{ color: COR[c.tipo] }} onPointerDown={(e) => { if (!ed) comecarCard(e, c); }}>
                  {/* #936: sem o código (E-01, C-01…) no carimbo, como no fórum (#926 PR 2): só o tipo */}
                  <span>{ROTULO[c.tipo]}</span>
                  <span className="h-px flex-1" style={{ background: alfa(COR[c.tipo], 33) }} />
                  {!leitor && !ed && <button type="button" aria-label="Editar card" title="Editar card" className="rounded p-1 opacity-70 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300" onPointerDown={(e) => e.stopPropagation()} onClick={() => setEditando(c.id)}><Pencil size={13} aria-hidden="true" /></button>}
                  {!leitor && <button type="button" aria-label="Apagar card" title="Apagar card" className="rounded p-1 opacity-70 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300" onPointerDown={(e) => e.stopPropagation()} onClick={() => apagar(c)}><Trash2 size={13} aria-hidden="true" /></button>}
                </div>
                {ed ? <Editor c={c} onSalvar={salvarTexto} /> : (
                  <>
                    {c.titulo && <div className={`font-semibold tracking-tight text-slate-900 dark:text-sky-50 ${c.tipo === "estudo" ? "text-[21px]" : "text-[15px]"}`}>{c.titulo}</div>}
                    {c.corpo ? <p className="mt-2 whitespace-pre-wrap text-slate-700 dark:text-sky-50/80">{c.corpo}</p> : !c.titulo && <p className="italic text-slate-600 dark:text-sky-100/[.62]">{leitor ? "…" : <><span className="so-mouse">duplo clique para escrever</span><span className="so-toque">toque no lápis para escrever</span></>}</p>}
                  </>
                )}
                {/* FÓRUM: o vídeo fixado no tema (abre no YouTube) */}
                {c.video && (
                  <a href={`https://www.youtube.com/watch?v=${c.video.id}`} target="_blank" rel="noopener noreferrer" onPointerDown={(e) => e.stopPropagation()} className="mt-2 block overflow-hidden rounded-md border border-rose-600/30 dark:border-rose-200/25">
                    <img src={`https://i.ytimg.com/vi/${c.video.id}/hqdefault.jpg`} alt={c.video.titulo} className="aspect-video w-full object-cover" />
                  </a>
                )}
                {c.fontes?.length ? (
                  <ul className="mt-2 space-y-1 border-t pt-2 text-[12px] text-emerald-800 dark:text-emerald-100/90" style={{ borderColor: ZB.fioVerde }}>
                    {c.fontes.map((f, k) => <li key={k}>✓ {f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer" className="underline decoration-dotted" onPointerDown={(e) => e.stopPropagation()}>{f.titulo}</a> : f.titulo}{f.ano ? ` (${f.ano})` : ""}</li>)}
                  </ul>
                ) : null}
                {/* #909: os artigos LIDOS (sem ✓ e sem a cor da confirmação): de onde veio, sem dizer que foi conferido */}
                {c.lidos?.length ? (
                  <div data-lidos className="mt-2 border-t pt-2 text-[12px] text-slate-700 dark:text-sky-100/80" style={{ borderColor: ZB.fio }}>
                    <p className="mb-1 font-semibold text-slate-700 dark:text-sky-100/90">Artigos lidos (citações não conferidas)</p>
                    <ul className="space-y-1">
                      {c.lidos.map((f, k) => <li key={k}>· {f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer" className="underline decoration-dotted" onPointerDown={(e) => e.stopPropagation()}>{f.titulo}</a> : f.titulo}{f.ano ? ` (${f.ano})` : ""}</li>)}
                    </ul>
                  </div>
                ) : null}
                {prof && (() => {
                  // #919 item 7: os 3 passos do guia, com ✓, até a pessoa fazer os três (no lugar do "Comece por…")
                  const guia = passosDoGuia(cards, c.id);
                  const passos = [["tema", "Escreva o tema", guia.tema], ["percurso", "Gerar percurso", guia.percurso], ["resposta", "Resposta certeira", guia.resposta]] as const;
                  return (<>
                    {!leitor && !guia.feitos && (
                      <ol data-guia className="mt-3 space-y-1 border-t pt-2.5 text-[13px] leading-snug text-slate-700 dark:text-sky-100/85" style={{ borderColor: ZB.fio }}>
                        {passos.map(([k, nome, feito], i) => (
                          <li key={k} data-passo={k} data-feito={feito ? "" : undefined} className={feito ? "flex items-center gap-2 text-emerald-800 dark:text-emerald-200/90" : "flex items-center gap-2"}>
                            <span aria-hidden="true" className="grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11px] font-semibold" style={{ borderColor: feito ? ZB.verde : ZB.fioForte }}>{feito ? "✓" : i + 1}</span>
                            <span>{nome}{feito ? <span className="sr-only"> (feito)</span> : null}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                    {estudoVazio(prof) ? (leitor && (
                      <p className="mt-3 border-t pt-2.5 text-[13px] leading-snug text-slate-700 dark:text-sky-100/80" style={{ borderColor: ZB.fio }}>Este estudo ainda não tem passos.</p>
                    )) : (
                      <div className="mt-3 border-t pt-2" style={{ borderColor: ZB.fio }}>
                        <div className="flex items-center justify-between font-mono text-[12px] tracking-[0.12em] text-slate-700 dark:text-sky-200/85"><span>PROFUNDIDADE</span><span>{prof.nota}/100</span></div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-sky-100 dark:bg-sky-950/60"><div className="h-full rounded-full" style={{ width: `${prof.nota}%`, background: ZB.progresso }} /></div>
                        <div className="mt-1 font-mono text-[12px] text-slate-700 dark:text-sky-200/85">{contagem(prof)}</div>
                      </div>
                    )}
                  </>);
                })()}
                {/* as AÇÕES do harness (dentro do card): o percurso (no estudo), a resposta certeira (no estudo e em cada
                    passo) e as ramificações à mão */}
                {B.gerando[c.id] && (() => {
                  // #919 (itens 9 e 14): na Resposta certeira, as etapas que o servidor já avisou (✓ feitas, ▮ a atual)
                  const etapas = B.gerando[c.id] === "resposta" ? etapasDoCard(B.progresso?.[c.id] ?? []) : [];
                  if (!etapas.length) return (
                    <div role="status" className="mt-2 font-mono text-[12px] tracking-wide text-slate-700 dark:text-sky-200/85"><span className="inline-block animate-pulse">▮</span> {B.gerando[c.id] === "percurso" ? "o percursor está traçando o caminho…" : "buscando na literatura e conferindo cada citação…"}</div>
                  );
                  return (
                    <ol role="status" aria-label="Progresso da Resposta certeira" className="mt-2 space-y-0.5 font-mono text-[12px] tracking-wide">
                      {etapas.map((e) => (
                        <li key={e.nome} className={e.feita ? "text-slate-600 dark:text-sky-200/60" : "text-slate-800 dark:text-sky-100"}>
                          {e.feita ? <span aria-hidden className="text-emerald-700 dark:text-emerald-300">✓</span> : <span aria-hidden className="inline-block animate-pulse">▮</span>} {e.nome}{e.feita ? "" : "…"}
                        </li>
                      ))}
                    </ol>
                  );
                })()}
                {erroCard[c.id] && (
                  <div role="alert" className="mt-2 rounded-lg border border-amber-600/50 dark:border-amber-300/50 bg-amber-50 dark:bg-[#211e1a] px-2.5 py-1.5 text-[13px] text-amber-900 dark:text-amber-50" onPointerDown={(e) => e.stopPropagation()}>
                    <p className="break-words">{erroCard[c.id]!.msg}</p>
                    <div className="mt-1 flex items-center justify-end gap-1">
                    {!leitor && <button type="button" onClick={() => void gerar(c, erroCard[c.id]!.acao)} className="shrink-0 whitespace-nowrap rounded-md px-1.5 py-1 font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-500/10 dark:hover:bg-amber-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600 dark:focus-visible:outline-amber-200">Tentar de novo</button>}
                    <button type="button" aria-label="Fechar aviso" onClick={() => fecharErro(c.id)} className="shrink-0 rounded-md p-1 text-amber-900 dark:text-amber-100/80 hover:bg-amber-500/10 dark:hover:bg-amber-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600 dark:focus-visible:outline-amber-200"><X size={14} aria-hidden="true" /></button>
                    </div>
                  </div>
                )}
                {!leitor && !ed && !B.gerando[c.id] && (c.tipo === "estudo" || c.tipo === "percurso" || c.tipo === "confirmacao" || c.tipo === "pergunta") && (() => {
                  // #919 item 4: UMA ação principal por card (âmbar cheio) fica sempre à mostra: no estudo, o percurso; no
                  // passo e na pergunta (#901 item 10), a resposta certeira. O resto aparece no "⋯ Mais" do card SELECIONADO
                  // (clicado, tocado ou focado pelo teclado), como no Miro e no FigJam.
                  const selecionado = focado === c.id, mais = selecionado && maisDe === c.id;
                  const respostaPrincipal = c.tipo === "percurso" || c.tipo === "pergunta", ambar = ativo === c.id;
                  return (
                    <div ref={mais ? maisRef : undefined} className="relative mt-2 flex flex-wrap gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
                      {c.tipo === "estudo" && <Botao principal={ambar} titulo="O percursor traça o caminho do estudo (cada passo vira um card à esquerda)" onClick={() => gerar(c, "percurso")}>⟵ Gerar percurso</Botao>}
                      {respostaPrincipal && <Botao principal={ambar} titulo="Busca na literatura: o que a citação confirma vira confirmação; o resto, especulação" onClick={() => gerar(c, "resposta")}>⟵ Resposta certeira</Botao>}
                      {selecionado && <Botao ref={maisBotaoRef} titulo="Mais ações deste card" expandido={mais} onClick={() => setMaisDe(mais ? null : c.id)}>⋯ Mais</Botao>}
                      {mais && <div data-mais={c.id} role="group" aria-label="Mais ações" className="absolute left-0 top-full z-[70] mt-1.5 flex w-max max-w-[260px] flex-col gap-1 rounded-xl border border-sky-900/25 dark:border-sky-300/35 bg-slate-50 dark:bg-[#061e34] p-1.5 shadow-[0_14px_32px_rgba(0,8,20,.55)]">
                        {c.tipo === "estudo" && <Botao titulo="Busca na literatura: o que a citação confirma vira confirmação; o resto, especulação" onClick={() => gerar(c, "resposta")}>⟵ Resposta certeira</Botao>}
                        {c.tipo === "estudo" && <Botao titulo="A prancha técnica do estudo: produto final, o que é factível, validação e o item que ele vira" onClick={() => setBlueprint(c.id)}>▤ Blueprint</Botao>}
                        <Botao titulo="Uma ideia ainda não confirmada: fica num card menor" onClick={() => ramificar(c, "especulacao")}>+ Especulação</Botao>
                        <Botao titulo="Uma nota ligada a este card" onClick={() => ramificar(c, "nota")}>+ Nota</Botao>
                      </div>}
                    </div>
                  );
                })()}
              </div>
            </div>
          );
        })}

        {/* os CURSORES de quem está no board */}
        {Object.entries(B.cursores).map(([id, k]) => (
          <div key={id} className="pointer-events-none absolute transition-[left,top] duration-100" style={{ left: k.x, top: k.y, zIndex: 80 }}>
            {fala.baloes[id] && <BalaoDeFala texto={fala.baloes[id].texto} />}
            <svg width="18" height="18" viewBox="0 0 18 18"><path d="M1 1 L16 7 L9 9 L7 16 Z" fill={k.cor} stroke="#031020" strokeWidth="1" /></svg>
            <span className="ml-3 rounded px-1.5 py-0.5 font-mono text-[12px] text-slate-950" style={{ background: k.cor }}>{k.nome}</span>
          </div>
        ))}
      </div>

      {/* #919 item 8: board sem nenhum card — boas-vindas no centro, com os dois jeitos de começar */}
      {board && !cards.length && !apagando && (
        <div data-board-vazio className="pointer-events-none absolute inset-0 z-[20] grid place-items-center px-6">
          <div className="pointer-events-auto max-w-[340px] rounded-xl border border-sky-900/20 dark:border-sky-300/30 bg-white/90 dark:bg-[#03182d]/90 px-5 py-4 text-center text-slate-900 dark:text-sky-50 shadow-xl" onPointerDown={(e) => e.stopPropagation()}>
            {leitor ? <p className="text-[14px]">Este board ainda está vazio.</p> : <>
              <p className="text-[15px] font-semibold">Comece criando um Estudo ou uma Pergunta</p>
              <p className="mt-1 text-[12.5px] text-slate-700 dark:text-sky-200/80">Ou dê um duplo clique em qualquer lugar para criar uma nota.</p>
              <div className="mt-3 flex justify-center gap-2">
                <button type="button" onClick={() => novo("estudo")} className="board-tool board-tool-primary"><BookOpen size={14} aria-hidden="true" /> Estudo</button>
                <button type="button" onClick={() => novo("pergunta")} className="board-tool"><HelpCircle size={14} aria-hidden="true" /> Pergunta</button>
              </div>
            </>}
          </div>
        </div>
      )}

      {/* Barra de ferramentas do quadro (acima da legenda z-[90] para Pessoas/Link não passarem por trás, #909 item 5) */}
      <div ref={barraRef} className="absolute inset-x-0 top-0 z-[94] flex min-h-[60px] flex-wrap items-center gap-2 border-b border-sky-900/15 dark:border-sky-300/20 bg-white/95 dark:bg-[#03182d]/95 px-3 py-2 text-[12px] text-slate-800 dark:text-sky-100 shadow-[0_8px_24px_rgba(0,8,20,.2)] backdrop-blur-md sm:px-4" onPointerDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}>
        {/* #919: a barra cai de 6 botões para 3 — o seletor de boards, "+ Criar" e "Compartilhar". O "Zaeon" saiu (o topo
            do site já mostra) e "Pessoas" + "Link" viraram o "Compartilhar" */}
        {/* o seletor de boards com o visual da Zaeon e "— de Fulano" (#901 itens 15 e 16) */}
        {onVoltar && <button type="button" onClick={() => { confirmarApagar(); onVoltar(); }} aria-label={rotuloVoltar === "Estudos" ? "Voltar aos estudos" : "Voltar ao blueprint"} className="board-tool"><ArrowLeft size={14} aria-hidden="true" /> <span className="max-sm:hidden">{rotuloVoltar}</span></button>}
        {board && <SeletorBoards board={board} compartilhados={B.compartilhados} presentes={B.presentes} onAbrir={abrirBoard} />}
        {!leitor && board && <MenuCriar onCriar={novo} />}
        {board && <ConvitesBoard boardId={board.id} dono={board.papel === "dono"} gerarLink={board.papel === "dono" ? () => B.convidar("leitor") : undefined} />}
        {B.forum && board && <button type="button" onClick={() => { confirmarApagar(); mudarVisao("forum"); }} className="board-tool"><MessagesSquare size={14} aria-hidden="true" /> <span className="sm:hidden">Fórum</span><span className="max-sm:hidden">Ver como fórum</span></button>}
        <div className="ml-auto flex items-center gap-2">
          {leitor && <span className="text-amber-800 dark:text-amber-200">Só leitura</span>}
          <span className="text-[12px] text-slate-700 dark:text-sky-200/80" role="status">{B.erroSalvar ? "Não salvo" : B.salvando || B.pendente ? "Salvando…" : "Salvo"}</span>
          {B.erroSalvar && <button type="button" className="rounded-md border border-amber-600/50 dark:border-amber-300/60 px-2 py-1 text-amber-900 dark:text-amber-100 hover:bg-amber-500/10 dark:hover:bg-amber-300/10" title={B.erroSalvar} onClick={() => void B.tentarSalvar()}>Tentar salvar</button>}
          <div className="flex -space-x-2" aria-label="Pessoas presentes">{B.presentes.map((p) => {
            const euMesmo = p.id === euId;
            const noAudio = euMesmo ? fala.euNaVoz : naVoz.has(p.id), falando = euMesmo ? fala.meuMic : micAberto.has(p.id);
            return (
              <div key={p.id} className="relative" aria-label={`${p.nome}${noAudio ? ", no áudio" : ""}${falando ? ", microfone aberto" : ""}`}>
                <div title={p.nome} className={`h-8 w-8 overflow-hidden rounded-full border-2 bg-sky-900 text-center text-xs leading-7 text-white ${falando ? "board-falando" : ""}`} style={{ borderColor: falando ? "#34d399" : p.cor }}>
                  {p.imagem ? <img src={p.imagem} alt={p.nome} className="h-full w-full object-cover" /> : p.nome.slice(0, 1).toUpperCase()}
                </div>
                {noAudio && <Headphones aria-hidden size={14} className="absolute -right-1 -top-1 rounded-full bg-white dark:bg-[#03182d] p-0.5 text-cyan-800 dark:text-cyan-200" />}
                {fala.baloes[p.id] && <BalaoDeFala texto={fala.baloes[p.id].texto} lado="baixo" />}
              </div>
            );
          })}</div>
        </div>
      </div>
      {B.erro && board && <div role="alert" className="absolute right-3 top-24 z-[90] max-w-[280px] rounded-lg border border-amber-600/40 dark:border-amber-300/40 bg-amber-50 dark:bg-[#211e1a] px-3 py-2 text-xs text-amber-900 dark:text-amber-100">{B.erro}</div>}
      {B.erroSalvar && <div role="alert" className="absolute right-3 top-24 z-[90] max-w-[280px] rounded-lg border border-amber-600/40 dark:border-amber-300/40 bg-amber-50 dark:bg-[#211e1a] px-3 py-2 text-xs text-amber-900 dark:text-amber-100">{B.erroSalvar}</div>}
      {apagando && (
        <div role="status" className="absolute bottom-16 left-1/2 z-[96] flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-4 rounded-lg border border-amber-600/60 dark:border-amber-300/70 bg-white dark:bg-[#0d3156] px-4 py-2.5 text-[13px] text-slate-900 dark:text-sky-50 shadow-[0_12px_32px_-12px_rgba(0,0,0,.7)]" onPointerDown={(e) => e.stopPropagation()}>
          <span className="truncate">Card “{apagando.nome}” apagado</span>
          <button type="button" onClick={desfazer} className="shrink-0 rounded-md px-2 py-1 font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-500/10 dark:hover:bg-amber-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600 dark:focus-visible:outline-amber-200">Desfazer</button>
        </div>
      )}
      <style>{`${CSS_BARRA_BOARD}.so-toque{display:none}@media (hover:none){.so-mouse{display:none}.so-toque{display:inline}}@keyframes board-pulso{0%,100%{box-shadow:0 0 0 2px #34d399}50%{box-shadow:0 0 0 5px rgba(52,211,153,.35)}}.board-falando{animation:board-pulso 1.2s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.board-falando{animation:none}}`}</style>
      {board && <ConversaDoBoard fala={fala} euId={euId} />}

      {/* o BLUEPRINT do estudo (a prancha técnica) */}
      {blueprint && board && (
        <BlueprintEstudo cards={board.cards} estudoId={blueprint} rev={board.rev} autorNome={(sessao?.user?.name as string | undefined) ?? "você"} podeEditar={!leitor}
          onSalvar={(c) => B.mudar([c])} onChecar={() => B.checarSelos(blueprint)} onFechar={() => setBlueprint(null)} />
      )}

      {/* Zoom + "Ver tudo" (#901 item 03), com o "?" da legenda (item 11). #926 PR 2: no celular fica EM PÉ no canto
          direito (nada por cima; a conversa virou o botão "Conversa" à esquerda); no computador, no meio do rodapé */}
      <div className="absolute bottom-3 right-3 z-[90] flex flex-col items-center gap-0.5 rounded-2xl border border-sky-900/25 dark:border-sky-300/35 bg-white/95 dark:bg-[#03182d]/95 px-1 py-1 text-[12px] text-slate-800 dark:text-sky-100 shadow-lg lg:right-auto lg:left-1/2 lg:-translate-x-1/2 lg:flex-row lg:gap-1 lg:rounded-full lg:px-2" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Aumentar zoom" className="order-1 rounded-full p-2 hover:bg-sky-900/5 dark:hover:bg-sky-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300 lg:order-3" onClick={() => zoomCentro(1.15)}><Plus size={15} aria-hidden="true" /></button>
        <span className="order-2 w-11 text-center tabular-nums">{Math.round(cam.z * 100)}%</span>
        <button type="button" aria-label="Diminuir zoom" className="order-3 rounded-full p-2 hover:bg-sky-900/5 dark:hover:bg-sky-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300 lg:order-1" onClick={() => zoomCentro(0.85)}><Minus size={15} aria-hidden="true" /></button>
        <button type="button" aria-label="Ver tudo" title="Ver todos os cards" className="order-4 flex items-center gap-1.5 rounded-full border-sky-900/20 dark:border-sky-300/25 p-2 lg:border-l hover:bg-sky-900/5 dark:hover:bg-sky-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300 lg:px-3" onClick={verTudo}><Maximize2 size={14} aria-hidden="true" /><span className="hidden lg:inline">Ver tudo</span></button>
        <button type="button" aria-label="Legenda" title="Legenda" aria-expanded={legendaAberta} aria-controls="board-legenda" className="order-5 rounded-full p-2 hover:bg-sky-900/5 dark:hover:bg-sky-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300" onClick={() => setLegendaAberta((v) => !v)}><HelpCircle size={15} aria-hidden="true" /></button>
      </div>
      {/* a LEGENDA: recolhível pelo "?" no computador e no celular para não cobrir cards (#901 item 11, #909 item 8) */}
      <div id="board-legenda" className={`absolute bottom-3 right-[60px] z-[90] lg:bottom-16 flex-col items-start gap-2 rounded-lg border border-sky-900/10 dark:border-sky-300/15 bg-white/95 dark:bg-[#03182d]/95 px-3 py-2 text-[12px] text-slate-700 dark:text-sky-100/85 shadow-lg lg:left-1/2 lg:right-auto lg:-translate-x-1/2 lg:flex-row lg:items-center lg:gap-4 lg:py-1.5 ${legendaAberta ? "flex" : "hidden"}`} onPointerDown={(e) => e.stopPropagation()}>
        <span className="flex items-center gap-1.5"><BookOpen size={13} aria-hidden="true" /> Fontes</span>
        <span style={{ color: COR.especulacao }}>┅ Especulação</span>
        <span className="flex items-center gap-1.5" style={{ color: COR.percurso }}><Sparkles size={13} aria-hidden="true" /> Percursos gerados</span>
        <span className="flex items-center gap-1.5" style={{ color: COR.pergunta }}><HelpCircle size={13} aria-hidden="true" /> Pergunta</span>
      </div>
      {/* a dica do teclado que o leitor de tela lê ao focar um card (#901 item 07) */}
      <p id="board-dica-teclado" className="sr-only">Setas movem o card; com Shift, o passo é maior. Enter edita.</p>
    </div>
  );
}

/**
 * #919 item 5b: quanto a câmera desce (+) ou sobe (−) para o card em edição ficar entre a barra de cima e a barra de
 * zoom (76 px). 0 = já está visível. Se o card for maior que o espaço, mostra o começo dele.
 */
export function deslocarParaVer(card: { top: number; bottom: number }, area: { top: number; bottom: number }, barra: number, base = 76): number {
  const topo = area.top + barra + 12, fundo = area.bottom - base;
  if (card.top < topo) return topo - card.top;
  if (card.bottom > fundo) return Math.max(fundo - card.bottom, topo - card.top);
  return 0;
}

/** #926 PR 2: o "Ver tudo" não desce abaixo disto (em 11% ninguém lia nada) */
export const ZOOM_MIN_VER_TUDO = 0.4;

/**
 * #926 PR 2: o tema ATIVO, o único com botão âmbar. É a raiz (o card sem pai) do card selecionado, se ela for um estudo
 * ou uma pergunta; sem seleção, o estudo principal (o primeiro estudo sem pai), ou a primeira pergunta solta.
 */
export function temaAtivo(cs: readonly CardEstudo[], selecionado: string | null): string | null {
  const porId = new Map(cs.map((c) => [c.id, c] as const));
  const podeAmbar = (c?: CardEstudo) => !!c && (c.tipo === "estudo" || c.tipo === "pergunta");
  let c = selecionado ? porId.get(selecionado) : undefined;
  for (let i = 0; c?.pai && porId.has(c.pai) && i < 30; i++) c = porId.get(c.pai);
  if (podeAmbar(c)) return c!.id;
  const raizes = cs.filter((k) => !k.pai || !porId.has(k.pai));
  return (raizes.find((k) => k.tipo === "estudo") ?? raizes.find((k) => k.tipo === "pergunta"))?.id ?? null;
}

/** #919 item 5: o board nunca abre com a letra pequena demais (no teste, abriu em 59%) */
export const ZOOM_MIN_AO_ABRIR = 0.8;

/**
 * Onde a câmera fica ao abrir um board (#901 item 03; #919 item 5). Exportada para teste.
 * - Celular (< 768 px): o card principal centrado, entre 80% e 85%.
 * - Computador: todos os cards, se couberem com 80% ou mais (até 100%); senão, o card principal a 80% — o "Ver tudo"
 *   continua mostrando tudo, com o zoom que precisar.
 */
export function camAoAbrir(cs: readonly CardEstudo[], largura: number): { x: number; y: number; z: number } {
  if (!cs.length) return { x: largura / 2, y: 160, z: 0.85 };
  const principal = cs.find((c) => c.tipo === "estudo" && !c.pai) ?? cs[0]!;
  const noPrincipal = (z: number, y: number) => ({ x: largura / 2 - (principal.x + principal.w / 2) * z, y: y - principal.y * z, z });
  if (largura < 768) return noPrincipal(Math.min(0.85, Math.max(ZOOM_MIN_AO_ABRIR, (largura - 48) / principal.w)), 160);
  const x0 = Math.min(...cs.map((c) => c.x)), x1 = Math.max(...cs.map((c) => c.x + c.w)), y0 = Math.min(...cs.map((c) => c.y));
  const z = Math.min(1, (largura - 140) / Math.max(1, x1 - x0));
  if (z < ZOOM_MIN_AO_ABRIR) return noPrincipal(ZOOM_MIN_AO_ABRIR, 130);
  return { x: largura / 2 - ((x0 + x1) / 2) * z, y: 130 - y0 * z, z };
}

type Prof = ReturnType<typeof profundidade>;
/** o estudo ainda não tem nada (nenhum passo, fonte, confirmação ou especulação) */
export function estudoVazio(p: Prof): boolean {
  return !p.nota && !p.passos && !p.fontes && !p.confirmacoes && !p.especulacoes;
}
/** só os contadores que existem ("2 passos · 1 fonte"), no singular ou no plural */
export function contagem(p: Prof): string {
  const itens: [number, string, string][] = [[p.passos, "passo", "passos"], [p.confirmacoes, "confirmação", "confirmações"], [p.fontes, "fonte", "fontes"], [p.especulacoes, "especulação", "especulações"]];
  return itens.filter(([n]) => n > 0).map(([n, um, varios]) => `${n} ${n === 1 ? um : varios}`).join(" · ");
}

/** #919 item 2: o que o "+ Criar" oferece, com uma linha dizendo para que serve cada um */
export const OPCOES_CRIAR: readonly { tipo: TipoCard; nome: string; linha: string }[] = [
  { tipo: "estudo", nome: "Estudo", linha: "Um tema para estudar: gera o percurso e a resposta certeira." },
  { tipo: "nota", nome: "Nota", linha: "Um lembrete ou uma ideia solta." },
  { tipo: "pergunta", nome: "Pergunta", linha: "Uma dúvida que pede a resposta certeira." },
];
const ICONE_CRIAR: Record<string, React.ReactNode> = { estudo: <BookOpen size={15} aria-hidden="true" />, nota: <FileText size={15} aria-hidden="true" />, pergunta: <HelpCircle size={15} aria-hidden="true" /> };

/** "+ Criar" (#919 item 2): um botão no lugar de "+ Estudo", "Nota" e "Pergunta"; fecha ao clicar fora e com Esc */
function MenuCriar({ onCriar }: { onCriar: (tipo: TipoCard) => void }) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null), gatilho = useRef<HTMLButtonElement>(null);
  const fechar = useCallback(() => setAberto(false), []);
  useFecharFora(raiz, aberto, fechar, gatilho);
  // no celular a barra quebra a linha e o "+ Criar" pode ficar à direita: a lista desliza para caber no board
  const lista = useRef<HTMLDivElement>(null);
  const [esquerda, setEsquerda] = useState(0);
  useLayoutEffect(() => {
    if (!aberto) { setEsquerda(0); return; }
    const ajustar = () => {
      const r = raiz.current, m = lista.current; if (!r || !m) return;
      const lim = r.closest("[data-board-raiz]")?.getBoundingClientRect() ?? { left: 0, right: window.innerWidth };
      if (lim.right <= lim.left) return;
      setEsquerda(deslocamentoDentroDoBoard(r.getBoundingClientRect(), m.offsetWidth || 290, lim));
    };
    ajustar();
    window.addEventListener("resize", ajustar);
    return () => window.removeEventListener("resize", ajustar);
  }, [aberto]);
  return (
    <div ref={raiz} className="relative">
      <button ref={gatilho} type="button" aria-haspopup="menu" aria-expanded={aberto} onClick={() => setAberto((v) => !v)} className="board-tool board-tool-primary"><Plus size={15} aria-hidden="true" /> Criar</button>
      {aberto && (
        <div ref={lista} role="menu" aria-label="Criar no board" style={{ left: esquerda }} className="absolute left-0 top-full z-[100] mt-2 flex w-[min(88vw,290px)] flex-col gap-0.5 rounded-xl border border-sky-900/20 dark:border-sky-300/30 bg-slate-50 dark:bg-[#061e34] p-1.5 shadow-xl">
          {OPCOES_CRIAR.map((o) => (
            <button key={o.tipo} type="button" role="menuitem" onClick={() => { setAberto(false); onCriar(o.tipo); }}
              className="flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-sky-900/5 dark:hover:bg-sky-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300">
              <span className="mt-0.5 shrink-0" style={{ color: COR[o.tipo] }}>{ICONE_CRIAR[o.tipo]}</span>
              <span className="min-w-0"><span className="block font-semibold text-slate-900 dark:text-sky-50">{o.nome}</span><span className="block text-[12px] leading-snug text-slate-700 dark:text-sky-200/80">{o.linha}</span></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const Botao = forwardRef<HTMLButtonElement, { children: React.ReactNode; principal?: boolean; onClick?: () => void; titulo?: string; desabilitado?: boolean; expandido?: boolean }>(function Botao({ children, principal, onClick, titulo, desabilitado, expandido }, ref) {
  return (
    <button ref={ref} type="button" title={titulo} disabled={desabilitado} onClick={onClick} data-principal={principal ? "" : undefined} aria-expanded={expandido}
      className={`rounded-md border px-2.5 py-1 text-[12px] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300 disabled:cursor-not-allowed disabled:opacity-40 ${principal ? "font-semibold hover:brightness-110" : "hover:bg-slate-900/5 dark:hover:bg-white/10"}`}
      style={principal ? { background: "#ffd36b", borderColor: "#ffd36b", color: SOBRE_AMBAR } : { borderColor: ZB.botaoBorda, color: ZB.botaoTexto }}>
      {children}
    </button>
  );
});

function Editor({ c, onSalvar }: { c: CardEstudo; onSalvar: (c: CardEstudo, titulo: string, corpo: string) => void }) {
  const [t, setT] = useState(c.titulo ?? ""), [b, setB] = useState(c.corpo ?? "");
  const fim = () => onSalvar(c, t, b);
  // #919 item 5b: foca sem o navegador rolar a área do board (o autoFocus rolava); a câmera é que traz o card
  const titulo = useRef<HTMLInputElement>(null);
  useEffect(() => { titulo.current?.focus({ preventScroll: true }); }, []);
  return (
    <div onPointerDown={(e) => e.stopPropagation()} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) fim(); }}>
      <input ref={titulo} value={t} onChange={(e) => setT(e.target.value)} placeholder="título" maxLength={200} className="mb-1 w-full rounded-sm border bg-sky-100 dark:bg-sky-950/40 px-1.5 py-1 font-mono text-[13px] text-slate-900 dark:text-sky-50 outline-none" style={{ borderColor: ZB.campoBorda }} onKeyDown={(e) => { if (e.key === "Escape") fim(); }} />
      <textarea value={b} onChange={(e) => setB(e.target.value)} placeholder="o que você sabe / quer descobrir…" rows={4} maxLength={6000} className="w-full resize-y rounded-sm border bg-sky-100 dark:bg-sky-950/40 px-1.5 py-1 text-[12.5px] text-slate-900 dark:text-sky-50 outline-none" style={{ borderColor: ZB.campoBorda }} onKeyDown={(e) => { if (e.key === "Escape") fim(); }} />
      <button type="button" onClick={fim} className="mt-2 rounded-md border border-cyan-600/50 dark:border-cyan-300/50 px-2 py-1 text-xs text-cyan-900 dark:text-cyan-100 hover:bg-cyan-600/10 dark:hover:bg-cyan-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300">Concluir edição</button>
    </div>
  );
}
