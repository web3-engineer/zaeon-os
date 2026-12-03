"use client";
/**
 * ConvitesBoard — o "Pessoas" do board: quem está no board (GET /membros, #901 item 05), a busca pelo nome para
 * convidar (só o dono) e os convites recebidos.
 * Convidar (#901 item 06): cada pessoa achada tem foto ou iniciais, a permissão dela ("Pode ver" já vem marcado: o
 * menor poder que serve) e o botão "Convidar" — clicar no nome não convida mais, para não chamar a pessoa errada.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Users } from "lucide-react";

type Pessoa = { id: string; name: string | null; image: string | null; course: string | null };
type Convite = { id: string; boardId: string; titulo: string; de: string; papel: string };
type Membro = { userId: string; nome: string; imagem: string | null; papel: string };

/** quanto tempo a lista de quem está no board pode demorar antes de virar "Tentar de novo" */
export const PRAZO_MEMBROS_MS = 10_000;
/** quem é convidado sem escolher só vê; o dono troca para "Pode editar" na própria linha */
export const PERMISSAO_PADRAO = "leitor";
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
  return <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-sky-300/40 bg-sky-900 text-[12px] font-semibold text-cyan-200">{iniciais(nome)}</span>;
}

export default function ConvitesBoard({ boardId, dono, abrir }: { boardId: string; dono: boolean; abrir: (id: string) => void }) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [busca, setBusca] = useState<"ociosa" | "buscando" | "pronta" | "erro">("ociosa");
  const [convites, setConvites] = useState<Convite[]>([]);
  const [papelDe, setPapelDe] = useState<Record<string, string>>({});
  const [mensagem, setMensagem] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erroConvites, setErroConvites] = useState(false);
  const [carregandoConvites, setCarregandoConvites] = useState(true);
  // a lista é DO BOARD que pediu (revisão do #903): trocar de board com o painel aberto não pode mostrar a do anterior
  const [lista, setLista] = useState<{ boardId: string; membros: Membro[] } | null>(null);
  const membros = lista?.boardId === boardId ? lista.membros : null;
  const [erroMembros, setErroMembros] = useState(false);
  const pedidoMembros = useRef(0);
  const raizRef = useRef<HTMLDivElement>(null);
  const painelRef = useRef<HTMLDivElement>(null);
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
  const carregar = useCallback(async () => {
    setCarregandoConvites(true);
    try {
      const r = await fetch("/api/estudos/convites", { cache: "no-store" });
      if (!r.ok) throw new Error("convites indisponíveis");
      const j = await r.json(); setConvites(j.convites); setErroConvites(false);
    } catch { setErroConvites(true); }
    finally { setCarregandoConvites(false); }
  }, []);
  useEffect(() => {
    void carregar();
    const timer = setInterval(() => void carregar(), 30000);
    return () => clearInterval(timer);
  }, [carregar]);
  // quem está no board: lido ao abrir o "Pessoas" (a rota já existia; a tela não usava)
  const lerMembros = useCallback(async () => {
    const n = ++pedidoMembros.current;
    setErroMembros(false);
    const ctrl = new AbortController(), prazo = setTimeout(() => ctrl.abort(), PRAZO_MEMBROS_MS);
    try {
      const r = await fetch(`/api/estudos/board/${boardId}/membros`, { cache: "no-store", signal: ctrl.signal });
      if (!r.ok) throw new Error("membros indisponíveis");
      const j = await r.json();
      if (n === pedidoMembros.current) setLista({ boardId, membros: Array.isArray(j?.membros) ? j.membros : [] });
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
  const responder = async (c: Convite, aceitar: boolean) => {
    setOcupado(true); setMensagem("");
    try {
      const r = await fetch(`/api/estudos/convites/${c.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aceitar }) });
      if (!r.ok) { setMensagem("Não foi possível responder ao convite."); return; }
      setConvites((atual) => atual.filter((v) => v.id !== c.id));
      if (aceitar) { setAberto(false); abrir(c.boardId); }
    } catch { setMensagem("Sem conexão. Tente novamente."); } finally { setOcupado(false); }
  };
  const noBoard = new Set((membros ?? []).map((m) => m.userId));
  return <div ref={raizRef} className="relative" onPointerDown={(e) => e.stopPropagation()}>
    <button type="button" onClick={() => setAberto(!aberto)} aria-expanded={aberto} className="board-tool"><Users size={14} aria-hidden="true" /> Pessoas{convites.length ? ` · ${convites.length}` : ""}</button>
    {aberto && <div ref={painelRef} data-painel-pessoas style={{ left: estiloPainel.left, ...(estiloPainel.maxWidth ? { maxWidth: estiloPainel.maxWidth } : {}), ...(estiloPainel.maxHeight ? { maxHeight: estiloPainel.maxHeight } : {}) }} className="absolute left-0 top-full z-[110] mt-2 max-h-[70vh] w-96 max-w-[calc(100vw-24px)] overflow-auto rounded-xl border border-sky-300/40 bg-[#071e35] p-3 text-[13px] text-sky-50 shadow-xl" onWheel={(e) => e.stopPropagation()}>
      <div className="mb-2 flex justify-between"><strong>Compartilhar board</strong><button type="button" onClick={() => setAberto(false)} aria-label="Fechar">✕</button></div>
      {dono && <><label className="block">Nome da pessoa<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Buscar pelo nome" className="mt-1 w-full rounded border border-sky-300/30 bg-sky-950 px-2 py-1.5" /></label>
        {busca === "buscando" && <p role="status" className="mt-2 text-sky-200/70">Buscando pessoas…</p>}
        {busca === "erro" && <p role="status" className="mt-2 text-amber-100">Não foi possível buscar pessoas. Tente novamente.</p>}
        {busca === "pronta" && pessoas.length === 0 && <p role="status" className="mt-2 text-sky-200/70">Nenhuma pessoa encontrada.</p>}
        <ul className="mt-2 max-h-56 space-y-1 overflow-auto">{pessoas.map((p) => {
          const n = p.name || "Sem nome";
          return <li key={p.id} className="flex items-center gap-2 rounded p-1.5">
            <Foto nome={p.name} imagem={p.image} />
            <div className="min-w-0 flex-1">
              <p className="truncate">{n}</p>
              <p className="truncate text-[12px] text-sky-200/75">{p.course ? `${p.course} · ` : ""}{p.id.slice(-6)}</p>
            </div>
            {membros === null ? <span className="shrink-0 text-[12px] text-sky-200/75">{erroMembros ? "—" : "Lendo…"}</span>
              : noBoard.has(p.id) ? <span className="shrink-0 text-[12px] text-sky-200/75">Já está no board</span> : <>
              <select aria-label={`Permissão de ${n}`} value={papelDe[p.id] ?? PERMISSAO_PADRAO} onChange={(e) => setPapelDe((s) => ({ ...s, [p.id]: e.target.value }))} className="shrink-0 rounded bg-sky-950 p-1 text-[12px]"><option value="leitor">Pode ver</option><option value="editor">Pode editar</option></select>
              <button type="button" disabled={ocupado} onClick={() => void convidar(p)} aria-label={`Convidar ${n}`} className="shrink-0 rounded-md bg-[#ffd36b] px-2.5 py-1 text-[12px] font-semibold text-[#051c32] hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:opacity-40">Convidar</button>
            </>}
          </li>;
        })}</ul></>}
      <div className={dono ? "mt-3 border-t border-sky-300/20 pt-2" : ""}><strong>Quem está no board</strong>
        {erroMembros ? <div role="alert" className="mt-1 text-amber-100"><p>Não foi possível ler quem está no board.</p><button type="button" onClick={() => void lerMembros()} className="mt-1 underline">Tentar de novo</button></div>
          : membros === null ? <p className="mt-1 text-sky-200/70">Lendo…</p>
          : <ul className="mt-1 space-y-1">{membros.map((m) => <li key={m.userId} className="flex items-center gap-2 p-1">
            <Foto nome={m.nome} imagem={m.imagem} />
            <span className="min-w-0 flex-1 truncate">{m.nome}</span>
            <span className="shrink-0 text-[12px] text-sky-200/75">{PAPEL[m.papel] ?? m.papel}</span>
          </li>)}</ul>}
      </div>
      <div className="mt-3 border-t border-sky-300/20 pt-2"><strong>Convites recebidos</strong>{carregandoConvites ? <p className="mt-1 text-sky-200/70">Carregando convites…</p> : erroConvites ? <div role="alert" className="mt-1 text-amber-100"><p>Não foi possível carregar os convites.</p><button type="button" onClick={() => void carregar()} className="mt-1 underline">Tentar novamente</button></div> : convites.length === 0 && <p className="mt-1 text-sky-200/70">Nenhum convite pendente.</p>}{convites.map((c) => <div key={c.id} className="mt-2 rounded border border-sky-300/20 p-2"><p>{c.de} convidou você para {c.titulo} ({c.papel === "editor" ? "editar" : "visualizar"}).</p><div className="mt-2 flex gap-2"><button disabled={ocupado} onClick={() => void responder(c, true)} className="rounded border border-sky-300/40 px-2 py-1">Aceitar</button><button disabled={ocupado} onClick={() => void responder(c, false)} className="rounded border border-sky-300/40 px-2 py-1">Recusar</button></div></div>)}</div>
      {mensagem && <p role="status" className="mt-2 text-sky-200">{mensagem}</p>}
    </div>}
  </div>;
}
