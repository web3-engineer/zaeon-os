"use client";
/**
 * ModalVideo — o modal SÓ DE VÍDEO do fórum de estudos (lib/estudos/forum-server). A IA indica um vídeo do tema; se não
 * servir, a pessoa diz o que faltou (opcional) e pede OUTRO ali mesmo: o recusado nunca volta pra ela e o motivo guia a
 * próxima busca. Embaixo do player, o feed do que ela já recebeu naquele card (o mais novo em cima). "Fixar no tema"
 * transforma o vídeo num subcard (pra todos). Esc fecha; o foco fica dentro do modal.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Pin, RefreshCw, X } from "lucide-react";
import type { CardEstudo } from "@/lib/estudos/board";

export type VideoDoModal = { vid: string; id: string; titulo: string; canal?: string; duracao?: string; status: "sugerido" | "recusado" | "fixado"; motivo?: string; em: string };
type BoardDoServidor = { id: string; rev: number } & Record<string, unknown>;

const miniatura = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

export default function ModalVideo({ boardId, card, podeFixar, inicial, onFechar, onFixou }: {
  boardId: string; card: CardEstudo; podeFixar: boolean;
  /** abrir já num vídeo (o card de vídeo fixado) */
  inicial?: { id: string; titulo: string };
  onFechar: () => void; onFixou?: (board: BoardDoServidor) => void;
}) {
  const [videos, setVideos] = useState<VideoDoModal[] | null>(inicial ? [] : null);
  const [atual, setAtual] = useState<{ id: string; titulo: string; vid?: string } | null>(inicial ?? null);
  const [pedindo, setPedindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [fixados, setFixados] = useState<Set<string>>(new Set());
  const caixa = useRef<HTMLDivElement>(null);

  const pedir = useCallback(async (motivoTexto?: string) => {
    setPedindo(true); setErro(null);
    const r = await fetch(`/api/estudos/board/${boardId}/videos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cardId: card.id, ...(motivoTexto !== undefined ? { motivo: motivoTexto } : {}) }) }).catch(() => null);
    setPedindo(false);
    const j = await r?.json().catch(() => ({})) as { video?: VideoDoModal; error?: string } | undefined;
    if (!r?.ok || !j?.video) { setErro(j?.error ?? "Sem conexão. Tente de novo."); return; }
    const v = j.video;
    setVideos((vs) => [v, ...(vs ?? []).map((x) => (x.status === "sugerido" && motivoTexto !== undefined ? { ...x, status: "recusado" as const, ...(motivoTexto ? { motivo: motivoTexto } : {}) } : x))]);
    setAtual({ id: v.id, titulo: v.titulo, vid: v.vid }); setRecusando(false); setMotivo("");
  }, [boardId, card.id]);

  // abre: carrega o histórico desta pessoa no card; sem nenhum (e sem vídeo inicial), já pede o primeiro
  useEffect(() => {
    let vivo = true;
    (async () => {
      const r = await fetch(`/api/estudos/board/${boardId}/videos?cardId=${encodeURIComponent(card.id)}`, { cache: "no-store" }).catch(() => null);
      if (!vivo) return;
      const vs = r?.ok ? ((await r.json()) as { videos: VideoDoModal[] }).videos : [];
      setVideos(vs);
      if (inicial) return;
      const ultimo = vs.find((v) => v.status !== "recusado");
      if (ultimo) setAtual({ id: ultimo.id, titulo: ultimo.titulo, vid: ultimo.vid });
      else void pedir();
    })();
    return () => { vivo = false; };
  }, [boardId, card.id, inicial, pedir]);

  // Esc fecha; Tab fica dentro do modal
  useEffect(() => {
    caixa.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onFechar(); return; }
      if (e.key !== "Tab" || !caixa.current) return;
      const fs = Array.from(caixa.current.querySelectorAll<HTMLElement>("button, input, iframe, a[href]")).filter((el) => !el.hasAttribute("disabled"));
      if (!fs.length) return;
      const primeiro = fs[0]!, ultimo = fs[fs.length - 1]!;
      if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onFechar]);

  const fixar = async () => {
    if (!atual?.vid) return;
    setErro(null);
    const r = await fetch(`/api/estudos/board/${boardId}/videos/${atual.vid}/fixar`, { method: "POST" }).catch(() => null);
    const j = await r?.json().catch(() => ({})) as { board?: BoardDoServidor; error?: string } | undefined;
    if (!r?.ok || !j?.board) { setErro(j?.error === "Sem permissão" ? "Só quem edita o board pode fixar." : "Não consegui fixar agora."); return; }
    setFixados((f) => new Set(f).add(atual.vid!));
    setVideos((vs) => (vs ?? []).map((v) => (v.vid === atual.vid ? { ...v, status: "fixado" } : v)));
    onFixou?.(j.board);
  };

  const tema = card.titulo?.trim() || card.corpo?.trim().slice(0, 80) || "este tema";
  return (
    <div className="fixed inset-0 z-[200] grid place-items-center bg-black/70 p-3" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onFechar(); }} onWheel={(e) => e.stopPropagation()}>
      <div ref={caixa} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Vídeos de referência: ${tema}`}
        className="flex max-h-[92vh] w-[min(96vw,860px)] flex-col overflow-hidden rounded-2xl border border-sky-300/35 bg-[#03182d] text-sky-50 shadow-2xl outline-none">
        <div className="flex items-center gap-2 border-b border-sky-300/20 px-4 py-2.5">
          <span className="font-mono text-[11px] tracking-[0.14em] text-rose-200/90">VÍDEO DE REFERÊNCIA</span>
          <span className="truncate text-[13px] text-sky-100/80">· {tema}</span>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="ml-auto rounded p-1 text-sky-200/80 hover:bg-sky-300/10"><X size={16} aria-hidden /></button>
        </div>
        <div className="overflow-y-auto p-4">
          <div className="aspect-video w-full overflow-hidden rounded-xl border border-sky-300/20 bg-black">
            {atual ? (
              <iframe key={atual.id} title={atual.titulo} src={`https://www.youtube-nocookie.com/embed/${atual.id}?rel=0`} className="h-full w-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
            ) : <div role="status" className="grid h-full place-items-center text-[13px] text-sky-200/70">{pedindo ? "Procurando um vídeo bom pra este tema…" : erro ? "" : "Carregando…"}</div>}
          </div>
          {atual && <p className="mt-2 text-[14px] font-semibold">{atual.titulo}</p>}
          {erro && <p role="alert" className="mt-2 rounded-lg bg-[#211e1a] px-3 py-1.5 text-[12.5px] text-amber-100">{erro}</p>}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {atual?.vid && podeFixar && (
              <button type="button" onClick={() => void fixar()} disabled={fixados.has(atual.vid)} className="flex h-9 items-center gap-1.5 rounded-full border border-emerald-300/70 px-3 text-[12.5px] font-semibold text-emerald-100 disabled:opacity-50">
                <Pin size={14} aria-hidden /> {fixados.has(atual.vid) ? "Fixado no tema" : "Fixar no tema"}
              </button>
            )}
            {!recusando ? (
              <button type="button" onClick={() => (atual ? setRecusando(true) : void pedir())} disabled={pedindo} className="flex h-9 items-center gap-1.5 rounded-full border border-sky-300/40 px-3 text-[12.5px] disabled:opacity-50">
                <RefreshCw size={14} aria-hidden /> {atual ? "Não serviu" : pedindo ? "Procurando…" : "Pedir um vídeo"}
              </button>
            ) : (
              <form className="flex min-w-0 flex-1 flex-wrap gap-1.5" onSubmit={(e) => { e.preventDefault(); void pedir(motivo.trim()); }}>
                <input autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} aria-label="O que faltou neste vídeo? (opcional)" placeholder="O que faltou? Ex.: mais curto, em português, mais prático (opcional)"
                  className="h-9 min-w-[200px] flex-1 rounded-full border border-sky-300/35 bg-black/20 px-3 text-[13px] text-white outline-none placeholder:text-sky-200/50 focus:border-cyan-300" />
                <button type="submit" disabled={pedindo} className="h-9 rounded-full border border-cyan-300/80 bg-cyan-700/40 px-3 text-[12.5px] font-semibold disabled:opacity-50">{pedindo ? "Procurando…" : "Pedir outro"}</button>
                <button type="button" onClick={() => setRecusando(false)} className="h-9 rounded-full px-2 text-[12.5px] text-sky-200/80">Cancelar</button>
              </form>
            )}
          </div>

          {!!videos?.length && (
            <div className="mt-5">
              <p className="mb-2 font-mono text-[11px] tracking-[0.12em] text-sky-200/70">O QUE A IA JÁ TE INDICOU AQUI</p>
              <ul className="space-y-2">
                {videos.map((v) => (
                  <li key={v.vid}>
                    <button type="button" onClick={() => setAtual({ id: v.id, titulo: v.titulo, vid: v.vid })} aria-current={atual?.id === v.id}
                      className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left ${atual?.id === v.id ? "border-cyan-300/70 bg-cyan-900/20" : "border-sky-300/15 hover:bg-sky-300/5"}`}>
                      <img src={miniatura(v.id)} alt="" className="h-14 w-24 shrink-0 rounded-md object-cover" />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[13px]">{v.titulo}</span>
                        <span className="block text-[11.5px] text-sky-200/65">
                          {[v.canal, v.duracao].filter(Boolean).join(" · ")}
                          {v.status === "fixado" && <span className="text-emerald-200"> · fixado</span>}
                          {v.status === "recusado" && <span className="text-rose-200/80"> · não serviu{v.motivo ? `: “${v.motivo}”` : ""}</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
