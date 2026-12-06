"use client";
/**
 * ComentariosDoCard — a DISCUSSÃO de um tema/subcard no fórum de estudos (lib/estudos/forum-server): várias pessoas
 * comentam, respondem (um nível) e apagam o que escreveram (o dono do board apaga qualquer um). Recarrega quando chega o
 * evento `comentario` daquele card no canal do board.
 */
import { Fragment, useCallback, useEffect, useState } from "react";
import { CornerDownRight, Trash2 } from "lucide-react";

export type Comentario = { id: string; cardId: string; userId: string; nome: string; imagem: string | null; texto: string; parentId: string | null; em: string };
type Ouvir = (evento: "comentario", fn: (d: { cardId?: string }) => void) => () => void;

const hora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function ComentariosDoCard({ boardId, cardId, euId, dono, ouvir, onContou }: {
  boardId: string; cardId: string; euId: string | null; dono: boolean; ouvir?: Ouvir; onContou?: (n: number) => void;
}) {
  const [lista, setLista] = useState<Comentario[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [respondendo, setRespondendo] = useState<Comentario | null>(null);
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/estudos/board/${boardId}/comentarios?cardId=${encodeURIComponent(cardId)}`, { cache: "no-store" }).catch(() => null);
    if (!r?.ok) { setErro("Não consegui carregar os comentários."); return; }
    const j = (await r.json()) as { comentarios: Comentario[] };
    setErro(null); setLista(j.comentarios); onContou?.(j.comentarios.length);
  }, [boardId, cardId, onContou]);
  useEffect(() => { void carregar(); }, [carregar]);
  useEffect(() => ouvir?.("comentario", (d) => { if (d?.cardId === cardId) void carregar(); }), [ouvir, cardId, carregar]);

  const enviar = async () => {
    const t = texto.trim(); if (!t || enviando) return;
    setEnviando(true); setErro(null);
    const r = await fetch(`/api/estudos/board/${boardId}/comentarios`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cardId, texto: t, ...(respondendo ? { parentId: respondendo.id } : {}) }) }).catch(() => null);
    setEnviando(false);
    if (!r?.ok) { setErro("Não consegui comentar agora. Tente de novo."); return; }
    setTexto(""); setRespondendo(null); void carregar();
  };
  const apagar = async (c: Comentario) => {
    const r = await fetch(`/api/estudos/board/${boardId}/comentarios/${c.id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { setErro("Não consegui apagar agora."); return; }
    void carregar();
  };

  const raizes = (lista ?? []).filter((c) => !c.parentId);
  const respostas = (id: string) => (lista ?? []).filter((c) => c.parentId === id);
  const item = (c: Comentario, resposta = false) => (
    <li key={c.id} data-comentario={c.id} className={`group ${resposta ? "ml-6" : ""}`}>
      <div className="flex items-baseline gap-2 text-[11.5px] text-sky-200/70">
        <span className="font-semibold text-sky-100">{c.userId === euId ? "Você" : c.nome}</span><span>{hora(c.em)}</span>
        {!resposta && <button type="button" onClick={() => setRespondendo(c)} className="ml-auto rounded px-1 text-sky-200/80 hover:text-white">Responder</button>}
        {(c.userId === euId || dono) && <button type="button" aria-label="Apagar comentário" onClick={() => void apagar(c)} className={`${resposta ? "ml-auto" : ""} rounded p-0.5 text-sky-200/60 hover:text-rose-200`}><Trash2 size={12} aria-hidden /></button>}
      </div>
      <p className="whitespace-pre-wrap text-[13px] text-sky-50/90">{c.texto}</p>
    </li>
  );

  return (
    <section aria-label="Comentários" className="mt-2 rounded-lg border border-sky-300/20 bg-black/15 p-2.5">
      {erro && <p role="alert" className="mb-1 text-[12px] text-amber-200">{erro} <button type="button" onClick={() => void carregar()} className="underline">Tentar de novo</button></p>}
      {lista === null && !erro ? <p className="text-[12px] text-sky-200/60">Carregando…</p> : (
        raizes.length ? <ul className="space-y-2">{raizes.map((c) => <Fragment key={c.id}>{item(c)}{respostas(c.id).map((r) => item(r, true))}</Fragment>)}</ul>
          : <p className="text-[12px] text-sky-200/70">Ninguém comentou ainda. Comece a discussão.</p>
      )}
      {respondendo && <p className="mt-2 flex items-center gap-1 text-[11.5px] text-cyan-200"><CornerDownRight size={12} aria-hidden /> Respondendo a {respondendo.userId === euId ? "você" : respondendo.nome} <button type="button" onClick={() => setRespondendo(null)} className="ml-1 underline">cancelar</button></p>}
      <form className="mt-2 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={2000} aria-label="Escrever um comentário" placeholder="Comentar…"
          className="h-9 min-w-0 flex-1 rounded-full border border-sky-300/35 bg-black/20 px-3 text-[13px] text-white outline-none placeholder:text-sky-200/50 focus:border-cyan-300" />
        <button type="submit" disabled={!texto.trim() || enviando} className="h-9 rounded-full border border-cyan-300/80 bg-cyan-700/40 px-3 text-[12.5px] font-semibold text-sky-50 disabled:opacity-40">Comentar</button>
      </form>
    </section>
  );
}
