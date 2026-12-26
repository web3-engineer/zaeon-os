"use client";
/**
 * QuemLeu — #998 PR 2 (item 13): no grupo, quem já leu a minha mensagem e quem ainda não. Folha que sobe de baixo no
 * celular e janela no meio no computador. Sem hora: a Zaeon guarda até onde cada um leu, não quando leu cada mensagem.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import AvatarPessoa from "./AvatarPessoa";
import { TXT, TXT_2, TXT_MUDO, VIDRO_POPOVER_SOLIDO } from "@/lib/canal/vidro";
import { useJanela } from "./useJanela";

type Pessoa = { id: string; nome: string; avatar: string | null };

export default function QuemLeu({ canalId, mensagemId, onFechar }: { canalId: string; mensagemId: string; onFechar: () => void }) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, onFechar);
  const [r, setR] = useState<{ leram: Pessoa[]; faltam: Pessoa[] } | "erro" | null>(null);
  useEffect(() => {
    let vivo = true;
    void fetch(`/api/canal/${canalId}/mensagem/${mensagemId}/leituras`).then((x) => (x.ok ? x.json() : null)).catch(() => null)
      .then((j) => { if (vivo) setR(j?.leram ? j : "erro"); });
    return () => { vivo = false; };
  }, [canalId, mensagemId]);
  const lista = (ps: Pessoa[], apagado = false) => (
    <ul>{ps.map((p) => (
      <li key={p.id} className="flex min-h-[48px] items-center gap-3 px-1">
        <span className={apagado ? "opacity-60" : ""}><AvatarPessoa src={p.avatar} nome={p.nome} chave={p.id} tam={36} /></span>
        <span className={`min-w-0 flex-1 truncate text-[14px] font-semibold ${apagado ? TXT_2 : TXT}`}>{p.nome}</span>
      </li>
    ))}</ul>
  );
  return createPortal(
    <div className="fixed inset-0 z-[600] flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px] dark:bg-black/60 sm:items-center sm:p-4" onClick={onFechar}>
      <div ref={janela} role="dialog" aria-modal="true" aria-label="Quem leu" tabIndex={-1} data-quem-leu="" onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[80dvh] w-full flex-col rounded-t-3xl px-4 pt-3 outline-none sm:max-w-[400px] sm:rounded-3xl ${VIDRO_POPOVER_SOLIDO}`} style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
        <div className="mb-1 flex shrink-0 items-center justify-between">
          <h2 className={`text-[16px] font-bold ${TXT}`}>Quem leu</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className={`grid h-10 w-10 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${TXT_2}`}><X className="h-4 w-4" aria-hidden /></button>
        </div>
        <div className="min-h-0 overflow-y-auto">
          {r === null ? <p role="status" className={`py-6 text-center text-[13px] ${TXT_MUDO}`}>Carregando…</p>
            : r === "erro" ? <p role="alert" className="py-6 text-center text-[13px] font-semibold text-rose-600 dark:text-rose-300">Não deu para ver quem leu. Feche e tente de novo.</p>
            : <>
              <h3 className={`flex items-center gap-1.5 pb-1 text-[13px] font-bold ${r.leram.length ? "text-cyan-800 dark:text-cyan-200" : TXT_2}`}>{r.leram.length ? <><span aria-hidden>✓✓</span> Lida por {r.leram.length}</> : "Ninguém leu ainda"}</h3>
              {lista(r.leram)}
              {r.faltam.length > 0 && r.leram.length > 0 && <h3 className={`pb-1 pt-3 text-[13px] font-bold ${TXT_2}`}>Ainda não {r.faltam.length === 1 ? "leu" : "leram"}</h3>}
              {lista(r.faltam, true)}
            </>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
