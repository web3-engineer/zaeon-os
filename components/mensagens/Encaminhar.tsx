"use client";
/**
 * Encaminhar — a janelinha "Encaminhar para…" (#988, ideia 9): a busca e as conversas que já existem (pessoas, grupos
 * e agentes com conversa). Tocou numa, a mensagem vai para lá (o mesmo POST de mandar mensagem) e a janela fecha.
 * O fundo escuro cobre a tela toda; Esc e tocar fora fecham.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search, X } from "lucide-react";
import AgentAvatar from "@/components/agents/AgentAvatar";
import AvatarPessoa, { AvatarGrupo } from "./AvatarPessoa";
import { casaBusca, ESMAECER_BORDAS } from "./ListaConversas";
import type { ItemLista } from "@/lib/mensagens/lista";
import { textoDaPrevia } from "@/lib/mensagens/emojisAgentes";
import { TXT, TXT_2, TXT_MUDO, VIDRO_POPOVER_SOLIDO } from "@/lib/canal/vidro";

type Destino = ItemLista & { id: string };

/** as conversas para onde dá para encaminhar: as que já existem (têm id), sem a de agora, sem repetir */
export function destinosDeEncaminhar(lista: { agentes?: ItemLista[]; conversas?: ItemLista[] } | null, menos: string): Destino[] {
  const vistos = new Set<string>();
  const out: Destino[] = [];
  for (const i of [...(lista?.conversas ?? []), ...(lista?.agentes ?? [])]) {
    if (!i.id || i.id === menos || vistos.has(i.id)) continue;
    if (i.tipo === "agente" && !i.ultima) continue;
    vistos.add(i.id);
    out.push(i as Destino);
  }
  return out;
}

export default function Encaminhar({ texto, canalAtual, onFechar, onEnviar }: {
  texto: string;
  canalAtual: string;
  onFechar: () => void;
  /** manda para a conversa escolhida; true = foi */
  onEnviar: (destino: Destino) => Promise<boolean>;
}) {
  const tituloId = useId();
  const [destinos, setDestinos] = useState<Destino[] | null>(null);
  const [busca, setBusca] = useState("");
  const [mandando, setMandando] = useState<string | null>(null);
  const [erro, setErro] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let vivo = true;
    void fetch("/api/mensagens").then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((j) => { if (vivo) { setDestinos(destinosDeEncaminhar(j, canalAtual)); if (!j) setErro(true); } });
    requestAnimationFrame(() => campo.current?.focus());
    return () => { vivo = false; };
  }, [canalAtual]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFechar]);

  const achados = useMemo(() => (destinos ?? []).filter((d) => casaBusca(d.titulo, busca)), [destinos, busca]);
  const mandar = async (d: Destino) => {
    if (mandando) return;
    setMandando(d.id); setErro(false);
    const ok = await onEnviar(d);
    setMandando(null);
    if (ok) onFechar(); else setErro(true);
  };

  return createPortal(
    <div data-encaminhar-fundo="" className="fixed inset-0 z-[600] flex items-start justify-center bg-slate-900/40 p-4 pt-[8vh] backdrop-blur-[2px] dark:bg-black/60" onClick={onFechar}>
      <div role="dialog" aria-modal="true" aria-labelledby={tituloId} data-encaminhar=""
        className={`flex max-h-[min(560px,calc(100%-2rem))] w-full max-w-[420px] flex-col rounded-3xl p-4 ${VIDRO_POPOVER_SOLIDO}`}
        onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 id={tituloId} className={`text-[17px] font-bold ${TXT}`}>Encaminhar para…</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar"
            className={`flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 hover:bg-slate-100 dark:border-white/15 dark:hover:bg-white/10 ${TXT_2}`}>
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <p data-encaminhar-previa="" className={`mb-3 truncate rounded-xl bg-slate-900/[0.05] px-3 py-2 text-[13px] dark:bg-white/[0.06] ${TXT_2}`}>{textoDaPrevia(texto)}</p>
        <label className="flex items-center gap-2.5 rounded-2xl border border-cyan-600/50 bg-white px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-cyan-500/40 dark:border-cyan-300/40 dark:bg-white/[0.04]">
          <Search className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-300" aria-hidden />
          <input ref={campo} id="mensagens-encaminhar-busca" name="encaminhar-busca" autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar conversa" aria-label="Buscar conversa para encaminhar"
            className={`min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-slate-500 dark:placeholder:text-white/45 ${TXT}`} />
        </label>
        <div className="-mx-1 mt-2 min-h-0 flex-1 overflow-y-auto px-1 pb-1" style={ESMAECER_BORDAS}>
          {destinos === null ? <p role="status" className={`px-2.5 py-4 text-[13px] ${TXT_MUDO}`}>Carregando as conversas…</p>
            : !achados.length ? <p role="status" className={`px-2.5 py-4 text-[13px] ${TXT_2}`}>{busca.trim() ? `Nenhuma conversa encontrada para “${busca.trim()}”` : "Nenhuma outra conversa ainda."}</p>
            : (
              <ul aria-label="Conversas">
                {achados.map((d) => (
                  <li key={d.id}>
                    <button type="button" onClick={() => void mandar(d)} disabled={!!mandando}
                      className="flex w-full min-h-[52px] items-center gap-3 rounded-2xl px-2.5 py-1.5 text-left hover:bg-cyan-500/10 focus-visible:bg-cyan-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60 disabled:opacity-60">
                      {d.tipo === "agente"
                        ? <AgentAvatar src={d.avatar} nome={d.titulo} size={38} agentId={d.chave} decorativa vivo={false} />
                        : d.tipo === "grupo" ? <AvatarGrupo membros={d.membros} agentes={d.agentesNoGrupo} tam={38} /> : <AvatarPessoa src={d.avatar} nome={d.titulo} chave={d.chave} tam={38} />}
                      <span className={`min-w-0 flex-1 truncate text-[14px] font-semibold ${TXT}`}>{d.titulo}</span>
                      <span className="text-[12px] font-semibold text-cyan-700 dark:text-cyan-300">{mandando === d.id ? "Enviando…" : "Enviar"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
        </div>
        {erro && <p role="alert" className="mt-2 text-[13px] font-semibold text-rose-600 dark:text-rose-300">Não deu para encaminhar. Tente de novo.</p>}
      </div>
    </div>,
    document.body,
  );
}
