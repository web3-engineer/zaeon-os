"use client";
/**
 * ConvitesBoard — o "Compartilhar" do board (#919 item 1; antes, "Pessoas" e "Link" separados): um botão só, como no
 * Google Docs, com:
 *  - Convidar pessoa (só o dono): a busca pelo nome, com foto ou iniciais, a permissão ("Pode ver" já vem marcado: o menor
 *    poder que serve; dois botões, Pode ver | Pode editar, e não uma lista do navegador) e o botão "Convidar" — clicar no nome não convida, para não chamar a pessoa errada (#901 item 06);
 *  - Copiar link de leitura (só o dono): o link vem do servidor e só DEPOIS é copiado; se o navegador recusar a cópia, o
 *    link fica num campo selecionável com "Copiar" (#901 item 14, que era o MenuLink);
 *  - Quem está no board (todos), e o dono tira alguém com "Remover" e "Desfazer" por REMOVER_MS (#919 item 5c, igual à
 *    Sala: a pessoa sai da lista na hora e o DELETE só vai quando o aviso some, ou ao fechar a janela).
 * #919 item 11: os convites RECEBIDOS saíram daqui — eles já aparecem no Perfil e no pop-up (#914, #917).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Share2 } from "lucide-react";
import { useFecharFora } from "./fecharFora";

type Pessoa = { id: string; name: string | null; image: string | null; course: string | null };
type Membro = { userId: string; nome: string; imagem: string | null; papel: string };

/** quanto tempo a lista de quem está no board pode demorar antes de virar "Tentar de novo" */
export const PRAZO_MEMBROS_MS = 10_000;
/** quem é convidado sem escolher só vê; o dono troca para "Pode editar" na própria linha */
export const PERMISSAO_PADRAO = "leitor";
/** quanto tempo o "Desfazer" de remover fica na janela (o mesmo da Sala) */
export const REMOVER_MS = 6000;
/** quanto tempo o "copiado" do link fica na tela */
export const AVISO_LINK_MS = 5000;
/** quanto tempo gerar o link ou tirar alguém pode demorar antes de virar erro (com "Tentar de novo") */
export const PRAZO_PEDIDO_MS = 15_000;

/** a promessa, ou null se passar do prazo */
function comPrazo<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((ok) => {
    const t = setTimeout(() => ok(null), ms);
    p.then((v) => { clearTimeout(t); ok(v); }, () => { clearTimeout(t); ok(null); });
  });
}
const PAPEL: Record<string, string> = { dono: "Dono", editor: "Pode editar", leitor: "Pode ver" };

/** "Ana Maria Souza" → "AM"; sem nome → "?" */
export function iniciais(nome: string | null | undefined): string {
  return (nome ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]!.toUpperCase()).join("") || "?";
}

/** #909 item 4: deslocamento horizontal do painel a partir da borda esquerda do botão para ficar sempre dentro do board */
export function deslocamentoDentroDoBoard(
  botao: { left: number; width: number },
  larguraPainel: number,
  limite: { left: number; right: number },
  margem = 8,
): number {
  const disponivel = Math.max(0, limite.right - limite.left - 2 * margem);
  const w = Math.min(larguraPainel, disponivel);
  const maxLeft = limite.right - margem - w;
  const x = Math.max(limite.left + margem, Math.min(botao.left, maxLeft));
  return Math.round(x - botao.left);
}

/** #909 item 5: altura máxima que cabe dentro do board abaixo do botão (com rolagem, sem passar do fundo) */
export function alturaMaximaNoBoard(botaoBottom: number, limiteBottom: number, margem = 16): number | undefined {
  const disponivel = Math.floor(limiteBottom - botaoBottom - margem);
  return disponivel > 0 ? Math.max(160, disponivel) : undefined;
}

function Foto({ nome, imagem }: { nome: string | null; imagem: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (imagem) return <img src={imagem} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />;
  return <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-sky-900/25 dark:border-sky-300/40 bg-sky-900 text-[12px] font-semibold text-cyan-800 dark:text-cyan-200">{iniciais(nome)}</span>;
}

/** #919: a permissão em dois botões lado a lado (no lugar do <select>, cuja lista aberta é desenhada pelo navegador e
 * fugia do design da Zaeon): um clique, as duas opções sempre à vista e igual em todo navegador. */
function EscolhaDePapel({ nome, valor, onEscolher }: { nome: string; valor: string; onEscolher: (papel: string) => void }) {
  return <div role="group" aria-label={`Permissão de ${nome}`} className="mt-1 inline-flex rounded-md border border-sky-900/20 dark:border-sky-300/30 bg-white dark:bg-[#0d3156] p-0.5">
    {(["leitor", "editor"] as const).map((papel) => {
      const marcado = valor === papel;
      return <button key={papel} type="button" aria-pressed={marcado} onClick={() => onEscolher(papel)}
        className={`rounded px-2 py-0.5 text-[12px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300 ${marcado ? "bg-sky-100 dark:bg-[#1d5a86] font-semibold text-slate-900 dark:text-sky-50 ring-1 ring-cyan-600/70 dark:ring-cyan-300/70" : "text-slate-700 dark:text-sky-200/80 hover:bg-sky-900/5 dark:hover:bg-sky-300/10 hover:text-slate-900 dark:hover:text-sky-50"}`}>
        {PAPEL[papel]}
      </button>;
    })}
  </div>;
}

type EstadoLink = { tipo: "gerando" } | { tipo: "copiado" } | { tipo: "manual"; link: string } | { tipo: "erro" } | null;

/** "Copiar link de leitura" (o antigo menu Link, #901 itens 12 e 14), agora dentro do Compartilhar */
function LinkDeLeitura({ gerar }: { gerar: () => Promise<string | null> }) {
  const [estado, setEstado] = useState<EstadoLink>(null);
  const gerando = estado?.tipo === "gerando";
  useEffect(() => {
    if (estado?.tipo !== "copiado") return;
    const t = setTimeout(() => setEstado(null), AVISO_LINK_MS);
    return () => clearTimeout(t);
  }, [estado]);
  const copiar = async () => {
    if (gerando) return;
    setEstado({ tipo: "gerando" });
    // sem link é FALHA do pedido (rede ou servidor), e um erro lançado não pode deixar o "Gerando link…" preso
    const link = await comPrazo(gerar(), PRAZO_PEDIDO_MS);
    if (!link) { setEstado({ tipo: "erro" }); return; }
    try { await navigator.clipboard.writeText(link); setEstado({ tipo: "copiado" }); }
    catch { setEstado({ tipo: "manual", link }); }
  };
  const copiarDeNovo = async (link: string) => {
    try { await navigator.clipboard.writeText(link); setEstado({ tipo: "copiado" }); } catch { /* fica o campo: dá pra selecionar e copiar à mão */ }
  };
  return (
    <div className="mt-3 border-t border-sky-900/15 dark:border-sky-300/20 pt-2">
      <button type="button" disabled={gerando} onClick={() => void copiar()} className="board-tool w-full justify-start disabled:cursor-wait disabled:opacity-60">
        {gerando ? "Gerando link…" : "Copiar link de leitura"}
      </button>
      <div role="status" className="mt-1.5 select-text text-[12.5px]">
        {estado?.tipo === "copiado" && <p className="text-slate-800 dark:text-sky-100">Link de leitura copiado — vale 7 dias.</p>}
        {estado?.tipo === "erro" && <p className="text-amber-900 dark:text-amber-100">Não consegui gerar o link agora. Tente de novo.</p>}
        {estado?.tipo === "manual" && (
          <div>
            <p>O navegador não deixou copiar. Copie o link de leitura (vale 7 dias):</p>
            <div className="mt-1.5 flex gap-2">
              <input readOnly value={estado.link} aria-label="Link de leitura" onFocus={(e) => e.currentTarget.select()}
                className="min-w-0 flex-1 select-text rounded border border-sky-900/20 dark:border-sky-300/30 bg-sky-100 dark:bg-sky-950 px-2 py-1.5 font-mono text-[12px] text-slate-900 dark:text-sky-50" />
              <button type="button" onClick={() => void copiarDeNovo(estado.link)} className="shrink-0 rounded-md bg-[#ffd36b] px-2.5 py-1 text-[12px] font-semibold text-[#051c32] hover:brightness-110">Copiar</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ConvitesBoard({ boardId, dono, gerarLink }: { boardId: string; dono: boolean; gerarLink?: () => Promise<string | null> }) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [busca, setBusca] = useState<"ociosa" | "buscando" | "pronta" | "erro">("ociosa");
  const [papelDe, setPapelDe] = useState<Record<string, string>>({});
  const [mensagem, setMensagem] = useState("");
  const [ocupado, setOcupado] = useState(false);
  // a lista é DO BOARD que pediu (revisão do #903): trocar de board com o painel aberto não pode mostrar a do anterior
  const [lista, setLista] = useState<{ boardId: string; membros: Membro[] } | null>(null);
  const membros = lista?.boardId === boardId ? lista.membros : null;
  const [erroMembros, setErroMembros] = useState(false);
  const pedidoMembros = useRef(0);
  /** quem está saindo (DELETE em voo) e quando a saída foi confirmada: uma lista lida ANTES disso não traz a pessoa de volta */
  const saindoEmVoo = useRef(new Set<string>());
  const saiuEm = useRef(new Map<string, number>());
  const raizRef = useRef<HTMLDivElement>(null);
  const painelRef = useRef<HTMLDivElement>(null);
  // #926 PR 2: a janela fecha com Esc e clicando fora (antes só pelo ✕ ou clicando no botão de novo)
  const botaoRef = useRef<HTMLButtonElement>(null);
  const fecharJanela = useCallback(() => setAberto(false), []);
  useFecharFora(raizRef, aberto, fecharJanela, botaoRef);
  const [estiloPainel, setEstiloPainel] = useState<{ left: number; maxWidth?: number; maxHeight?: number }>({ left: 0 });
  useLayoutEffect(() => {
    if (!aberto) { setEstiloPainel({ left: 0 }); return; }
    const ajustar = () => {
      const raiz = raizRef.current, painel = painelRef.current;
      if (!raiz || !painel) return;
      const rb = raiz.getBoundingClientRect();
      const boardEl = raiz.closest("[data-board-raiz]");
      const lim = boardEl ? boardEl.getBoundingClientRect() : { left: 0, right: window.innerWidth, bottom: window.innerHeight };
      if (lim.right <= lim.left) return;
      const maxWidth = Math.max(200, Math.floor(lim.right - lim.left - 16));
      const left = deslocamentoDentroDoBoard(rb, Math.min(painel.offsetWidth || 384, maxWidth), lim);
      const maxHeight = lim.bottom > 0 ? alturaMaximaNoBoard(rb.bottom + 8, lim.bottom) : undefined;
      setEstiloPainel({ left, maxWidth, ...(maxHeight ? { maxHeight } : {}) });
    };
    ajustar();
    window.addEventListener("resize", ajustar);
    return () => window.removeEventListener("resize", ajustar);
  }, [aberto, dono]);
  // quem está no board: lido ao abrir o "Compartilhar"
  const lerMembros = useCallback(async () => {
    const n = ++pedidoMembros.current;
    setErroMembros(false);
    const ctrl = new AbortController(), prazo = setTimeout(() => ctrl.abort(), PRAZO_MEMBROS_MS), lidoEm = Date.now();
    try {
      const r = await fetch(`/api/estudos/board/${boardId}/membros`, { cache: "no-store", signal: ctrl.signal });
      if (!r.ok) throw new Error("membros indisponíveis");
      const j = await r.json();
      const ms: Membro[] = Array.isArray(j?.membros) ? j.membros : [];
      const fora = (m: Membro) => saindoEmVoo.current.has(m.userId) || (saiuEm.current.get(m.userId) ?? -1) >= lidoEm;
      if (n === pedidoMembros.current) setLista({ boardId, membros: ms.filter((m) => !fora(m)) });
    } catch { if (n === pedidoMembros.current) setErroMembros(true); }
    finally { clearTimeout(prazo); }
  }, [boardId]);
  useEffect(() => { if (aberto) void lerMembros(); else { pedidoMembros.current++; setLista(null); } }, [aberto, lerMembros]);
  // a permissão escolhida vale só pra este board: trocar de board volta tudo pra "Pode ver" (revisão do #903)
  useEffect(() => { setPapelDe({}); }, [boardId]);
  useEffect(() => {
    if (!aberto || !dono || nome.trim().length < 2) { setPessoas([]); setBusca("ociosa"); return; }
    const ctrl = new AbortController();
    setPessoas([]); setBusca("buscando");
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(`/api/estudos/board/${boardId}/pessoas?q=${encodeURIComponent(nome.trim())}`, { signal: ctrl.signal });
        if (!r.ok) throw new Error("busca indisponível");
        const j = await r.json();
        if (!ctrl.signal.aborted) { setPessoas(j?.pessoas ?? []); setBusca("pronta"); }
      } catch { if (!ctrl.signal.aborted) setBusca("erro"); }
    }, 300);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [aberto, boardId, dono, nome]);
  const convidar = async (p: Pessoa) => {
    setOcupado(true); setMensagem("");
    try {
      const r = await fetch(`/api/estudos/board/${boardId}/pessoas`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: p.id, papel: papelDe[p.id] ?? PERMISSAO_PADRAO }) });
      setMensagem(r.ok ? `Convite enviado para ${p.name || "colega"}.` : r.status === 409 ? "Essa pessoa já participa do board." : "Não foi possível enviar o convite.");
      if (r.ok) { setNome(""); setPessoas([]); }
    } catch { setMensagem("Sem conexão. Tente novamente."); } finally { setOcupado(false); }
  };

  // ── remover com "Desfazer" (#919 item 5c): sai da lista na hora; o DELETE espera o aviso sumir ──
  const [saindo, setSaindo] = useState<(Membro & { boardId: string }) | null>(null);
  const saindoRef = useRef(saindo);
  const timerSaida = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmarSaida = useCallback(() => {
    const m = saindoRef.current; if (!m) return;
    if (timerSaida.current) { clearTimeout(timerSaida.current); timerSaida.current = null; }
    saindoRef.current = null; setSaindo(null);
    saindoEmVoo.current.add(m.userId);
    void (async () => {
      const ctrl = new AbortController(), prazo = setTimeout(() => ctrl.abort(), PRAZO_PEDIDO_MS);
      try {
        const r = await fetch(`/api/estudos/board/${m.boardId}/pessoas?userId=${encodeURIComponent(m.userId)}`, { method: "DELETE", signal: ctrl.signal });
        if (!r.ok) throw new Error("falhou");
        saiuEm.current.set(m.userId, Date.now());
        setLista((l) => (l && l.boardId === m.boardId ? { ...l, membros: l.membros.filter((x) => x.userId !== m.userId) } : l));
      } catch {
        // não saiu: a lista volta a mostrar a pessoa, com o aviso
        setMensagem(`Não consegui tirar ${m.nome || "a pessoa"} do board. Tente de novo.`);
        setLista((l) => (l && l.boardId === m.boardId && !l.membros.some((x) => x.userId === m.userId) ? { ...l, membros: [...l.membros, m] } : l));
      } finally { clearTimeout(prazo); saindoEmVoo.current.delete(m.userId); }
    })();
  }, []);
  const remover = (m: Membro) => {
    confirmarSaida(); // uma segunda remoção confirma a primeira
    const s = { ...m, boardId };
    saindoRef.current = s; setSaindo(s); setMensagem("");
    setLista((l) => (l ? { ...l, membros: l.membros.filter((x) => x.userId !== m.userId) } : l));
    timerSaida.current = setTimeout(confirmarSaida, REMOVER_MS);
  };
  const desfazerSaida = () => {
    const m = saindoRef.current; if (!m) return;
    if (timerSaida.current) { clearTimeout(timerSaida.current); timerSaida.current = null; }
    saindoRef.current = null; setSaindo(null);
    setLista((l) => (l && l.boardId === m.boardId && !l.membros.some((x) => x.userId === m.userId) ? { ...l, membros: [...l.membros, { userId: m.userId, nome: m.nome, imagem: m.imagem, papel: m.papel }] } : l));
  };
  // fechar a janela, trocar de board ou sair confirmam a remoção que estava esperando
  useEffect(() => { if (!aberto) confirmarSaida(); }, [aberto, confirmarSaida]);
  useEffect(() => () => confirmarSaida(), [boardId, confirmarSaida]);

  const noBoard = new Set((membros ?? []).map((m) => m.userId));
  return <div ref={raizRef} className="relative" onPointerDown={(e) => e.stopPropagation()}>
    <button ref={botaoRef} type="button" onClick={() => setAberto(!aberto)} aria-expanded={aberto} className="board-tool"><Share2 size={14} aria-hidden="true" /> Compartilhar</button>
    {aberto && <div ref={painelRef} data-painel-pessoas style={{ left: estiloPainel.left, ...(estiloPainel.maxWidth ? { maxWidth: estiloPainel.maxWidth } : {}), ...(estiloPainel.maxHeight ? { maxHeight: estiloPainel.maxHeight } : {}) }} className="absolute left-0 top-full z-[110] mt-2 max-h-[70vh] w-96 max-w-[calc(100vw-24px)] overflow-auto rounded-xl border border-sky-900/25 dark:border-sky-300/40 bg-slate-50 dark:bg-[#071e35] p-3 text-[13px] text-slate-900 dark:text-sky-50 shadow-xl" onWheel={(e) => e.stopPropagation()}>
      <div className="mb-2 flex justify-between"><strong>Compartilhar board</strong><button type="button" onClick={() => setAberto(false)} aria-label="Fechar">✕</button></div>
      {dono && <><label className="block">Convidar pessoa<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Buscar pelo nome" className="mt-1 w-full rounded border border-sky-900/20 dark:border-sky-300/30 bg-sky-100 dark:bg-sky-950 px-2 py-1.5" /></label>
        {busca === "buscando" && <p role="status" className="mt-2 text-slate-600 dark:text-sky-200/70">Buscando pessoas…</p>}
        {busca === "erro" && <p role="status" className="mt-2 text-amber-900 dark:text-amber-100">Não foi possível buscar pessoas. Tente novamente.</p>}
        {busca === "pronta" && pessoas.length === 0 && <p role="status" className="mt-2 text-slate-600 dark:text-sky-200/70">Nenhuma pessoa encontrada.</p>}
        <ul className="mt-2 max-h-56 space-y-1 overflow-auto">{pessoas.map((p) => {
          const n = p.name || "Sem nome";
          return <li key={p.id} className="flex items-center gap-2 rounded p-1.5">
            <Foto nome={p.name} imagem={p.image} />
            <div className="min-w-0 flex-1">
              <p className="truncate">{n}</p>
              <p className="truncate text-[12px] text-slate-600 dark:text-sky-200/75">{p.course ? `${p.course} · ` : ""}{p.id.slice(-6)}</p>
              {membros !== null && !noBoard.has(p.id) && <EscolhaDePapel nome={n} valor={papelDe[p.id] ?? PERMISSAO_PADRAO} onEscolher={(papel) => setPapelDe((s) => ({ ...s, [p.id]: papel }))} />}
            </div>
            {membros === null ? <span className="shrink-0 text-[12px] text-slate-600 dark:text-sky-200/75">{erroMembros ? "—" : "Lendo…"}</span>
              : noBoard.has(p.id) ? <span className="shrink-0 text-[12px] text-slate-600 dark:text-sky-200/75">Já está no board</span>
              : <button type="button" disabled={ocupado} onClick={() => void convidar(p)} aria-label={`Convidar ${n}`} className="shrink-0 rounded-md bg-[#ffd36b] px-2.5 py-1 text-[12px] font-semibold text-[#051c32] hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300 disabled:opacity-40">Convidar</button>}
          </li>;
        })}</ul>
        {gerarLink && <LinkDeLeitura gerar={gerarLink} />}</>}
      <div className={dono ? "mt-3 border-t border-sky-900/15 dark:border-sky-300/20 pt-2" : ""}><strong>Quem está no board</strong>
        {erroMembros ? <div role="alert" className="mt-1 text-amber-900 dark:text-amber-100"><p>Não foi possível ler quem está no board.</p><button type="button" onClick={() => void lerMembros()} className="mt-1 underline">Tentar de novo</button></div>
          : membros === null ? <p className="mt-1 text-slate-600 dark:text-sky-200/70">Lendo…</p>
          : <ul className="mt-1 space-y-1">{membros.map((m) => <li key={m.userId} className="flex items-center gap-2 p-1">
            <Foto nome={m.nome} imagem={m.imagem} />
            <span className="min-w-0 flex-1 truncate">{m.nome}</span>
            <span className="shrink-0 text-[12px] text-slate-600 dark:text-sky-200/75">{PAPEL[m.papel] ?? m.papel}</span>
            {dono && m.papel !== "dono" && <button type="button" onClick={() => remover(m)} aria-label={`Remover ${m.nome || "pessoa"}`} className="shrink-0 rounded px-1.5 py-1 text-[12px] text-rose-700 dark:text-rose-200 hover:bg-rose-500/10 dark:hover:bg-rose-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300">Remover</button>}
          </li>)}</ul>}
        {saindo && <div role="status" className="mt-2 flex items-center gap-3 rounded-lg border border-amber-600/50 dark:border-amber-300/60 bg-white dark:bg-[#0d3156] px-3 py-2">
          <span className="min-w-0 flex-1 truncate">{saindo.nome || "A pessoa"} saiu do board</span>
          <button type="button" onClick={desfazerSaida} className="shrink-0 rounded-md px-2 py-1 font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-500/10 dark:hover:bg-amber-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600 dark:focus-visible:outline-amber-200">Desfazer</button>
        </div>}
      </div>
      {mensagem && <p role="status" className="mt-2 text-slate-700 dark:text-sky-200">{mensagem}</p>}
    </div>}
  </div>;
}
