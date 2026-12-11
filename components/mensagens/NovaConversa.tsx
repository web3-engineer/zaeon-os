"use client";
/**
 * NovaConversa (#963) — a janela do "+ Nova conversa" das Mensagens. Antes ela reaproveitava a caixa de convite do
 * Escritório (falava em "escritórios de turma e aberto", repetia a explicação duas vezes, não tinha título nem × e só
 * convidava). Agora, como o "Nova conversa" do WhatsApp e o "New message" do Slack:
 *   - título e × (o Esc também fecha); um campo só, já com o cursor: "Buscar pessoa ou digitar e-mail";
 *   - sem nada digitado: os seus contatos e os agentes, com foto — um clique abre a conversa;
 *   - digitando: filtra; sem ninguém na lista, aparece "Convidar …" (pelo e-mail ou pelo nome, a mesma rota de sempre,
 *     POST /api/canal/convites) e a resposta sai ali mesmo, sem fechar a janela.
 * O convite só alcança quem já tem conta na Zaeon (a rota responde "Ninguém com esse e-mail na Zaeon").
 */
import { useEffect, useId, useRef, useState } from "react";
import { X, Search, UserPlus } from "lucide-react";
import AgentAvatar from "@/components/agents/AgentAvatar";
import AvatarPessoa from "./AvatarPessoa";
import { casaBusca, ESMAECER_BORDAS } from "./ListaConversas";
import type { ItemLista } from "@/lib/mensagens/lista";
import { TXT, TXT_2, TXT_MUDO, VIDRO_POPOVER_SOLIDO } from "@/lib/canal/vidro";

/** quantos de cada grupo aparecem sem busca (a janela não vira uma segunda lista inteira) */
const SUGESTOES = 5;

/** a resposta do convite; `canalId` quando já são contatos (a janela abre essa conversa) */
export type ResultadoConvite = { ok: boolean; msg: string; canalId?: string };

export const pareceEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

export default function NovaConversa({ agentes, conversas, onAbrir, onConvidar, onAbrirCanal, onFechar }: {
  agentes: ItemLista[];
  conversas: ItemLista[];
  onAbrir: (item: ItemLista) => void;
  onConvidar: (para: string) => Promise<ResultadoConvite>;
  /** já são contatos: abre a conversa que a rota devolveu (pode não estar na lista) */
  onAbrirCanal?: (canalId: string, titulo: string) => void;
  onFechar: () => void;
}) {
  const [busca, setBusca] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoConvite | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const janela = useRef<HTMLDivElement>(null);
  const buscaAtual = useRef("");
  buscaAtual.current = busca.trim();
  const tituloId = useId();

  useEffect(() => { campo.current?.focus(); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onFechar(); return; }
      // #963: o Tab fica dentro da janela (não escapa para a lista escondida atrás dela)
      if (e.key !== "Tab" || !janela.current) return;
      const foco = [...janela.current.querySelectorAll<HTMLElement>("button:not([disabled]), input, [href], [tabindex]:not([tabindex='-1'])")];
      if (!foco.length) return;
      const [primeiro, ultimo] = [foco[0], foco[foco.length - 1]];
      const dentro = janela.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === primeiro || !dentro)) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && (document.activeElement === ultimo || !dentro)) { e.preventDefault(); primeiro.focus(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onFechar]);

  const termo = busca.trim();
  const pessoas = conversas.filter((c) => casaBusca(c.titulo, termo)).slice(0, termo ? undefined : SUGESTOES);
  const ags = agentes.filter((a) => casaBusca(a.titulo, termo)).slice(0, termo ? undefined : SUGESTOES);
  const ninguem = !!termo && !pessoas.length && !ags.length;
  const podeConvidar = termo.length >= 3;

  const convidar = async () => {
    if (!podeConvidar || enviando) return;
    setEnviando(true); setResultado(null);
    const pedido = termo;
    try {
      const r = await onConvidar(pedido);
      if (buscaAtual.current !== pedido) return;   // #963: a busca mudou enquanto esperava — a resposta antiga não aparece
      if (r.canalId && onAbrirCanal) { onAbrirCanal(r.canalId, pedido); onFechar(); return; }
      setResultado(r);
    } finally { setEnviando(false); }
  };
  const abrir = (i: ItemLista) => { onAbrir(i); onFechar(); };

  const linha = (i: ItemLista) => (
    <li key={`${i.tipo}:${i.id ?? i.chave}`}>
      <button type="button" onClick={() => abrir(i)}
        className="group flex w-full min-h-[52px] items-center gap-3 rounded-2xl px-2.5 py-1.5 text-left hover:bg-cyan-500/10 focus-visible:bg-cyan-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60">
        {i.tipo === "agente"
          ? <AgentAvatar src={i.avatar} nome={i.titulo} size={38} agentId={i.chave} />
          : <AvatarPessoa src={i.avatar} nome={i.titulo} chave={i.chave} tam={38} grupo={i.tipo === "grupo"} />}
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[14px] font-semibold ${TXT}`}>{i.titulo}</span>
          <span className={`block truncate text-[12px] ${TXT_MUDO}`}>{i.tipo === "agente" ? "Agente da Zaeon" : i.tipo === "grupo" ? "Grupo" : "Contato"}</span>
        </span>
        <span className="text-[12px] font-semibold text-cyan-700 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 dark:text-cyan-300">Conversar</span>
      </button>
    </li>
  );

  return (
    <div className="absolute inset-0 z-20 flex items-start justify-center bg-slate-900/30 p-4 pt-[8vh] backdrop-blur-[2px] dark:bg-black/50" onClick={onFechar}>
      <div ref={janela} role="dialog" aria-modal="true" aria-labelledby={tituloId} data-nova-conversa-janela=""
        className={`flex max-h-[min(560px,calc(100%-2rem))] w-full max-w-[440px] flex-col rounded-3xl p-4 ${VIDRO_POPOVER_SOLIDO}`}
        onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id={tituloId} className={`text-[17px] font-bold ${TXT}`}>Nova conversa</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar"
            className={`flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 hover:bg-slate-100 dark:border-white/15 dark:hover:bg-white/10 ${TXT_2}`}>
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <label className="flex items-center gap-2.5 rounded-2xl border border-cyan-600/50 bg-white px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-cyan-500/40 dark:border-cyan-300/40 dark:bg-white/[0.04]">
          <Search className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-300" aria-hidden />
          <input ref={campo} value={busca} onChange={(e) => { setBusca(e.target.value); setResultado(null); }}
            onKeyDown={(e) => { if (e.key === "Enter") { if (pessoas.length + ags.length === 1) abrir((pessoas[0] ?? ags[0])!); else if (ninguem) void convidar(); } }}
            placeholder="Buscar pessoa ou digitar e-mail" aria-label="Buscar pessoa ou digitar e-mail"
            className={`min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-slate-500 dark:placeholder:text-white/45 ${TXT}`} />
        </label>

        <div className="-mx-1 mt-2 min-h-0 flex-1 overflow-y-auto px-1 pb-1" style={ESMAECER_BORDAS}>
          {pessoas.length > 0 && <>
            <h3 className={`px-2.5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider ${TXT_MUDO}`}>{termo ? "Conversas" : "Seus contatos"}</h3>
            <ul>{pessoas.map(linha)}</ul>
          </>}
          {ags.length > 0 && <>
            <h3 className={`px-2.5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider ${TXT_MUDO}`}>Agentes</h3>
            <ul>{ags.map(linha)}</ul>
          </>}

          {ninguem && (
            <div className="pt-3">
              <h3 className={`px-2.5 pb-1 text-[11px] font-bold uppercase tracking-wider ${TXT_MUDO}`}>Ninguém na sua lista</h3>
              <div className="flex items-center gap-3 rounded-2xl bg-cyan-500/[0.08] px-2.5 py-2 ring-1 ring-inset ring-cyan-600/25 dark:ring-cyan-300/20">
                <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-cyan-600/15 text-cyan-700 dark:text-cyan-300"><UserPlus className="h-[18px] w-[18px]" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-[14px] font-semibold ${TXT}`}>Convidar {termo}</span>
                  <span className={`block text-[12px] ${TXT_MUDO}`}>{pareceEmail(termo) ? "Pelo e-mail da conta dela na Zaeon" : "Pelo nome; se houver dúvida, use o e-mail"}</span>
                </span>
                <button type="button" onClick={() => void convidar()} disabled={!podeConvidar || enviando}
                  className="min-h-[36px] shrink-0 rounded-full bg-cyan-700 px-3.5 text-[12.5px] font-bold text-white hover:bg-cyan-800 disabled:opacity-50">
                  {enviando ? "Convidando…" : "Convidar"}
                </button>
              </div>
              {resultado && (
                <p role={resultado.ok ? "status" : "alert"}
                  className={`mt-2 rounded-xl px-3 py-2 text-[13px] ${resultado.ok ? "bg-emerald-500/10 text-emerald-700 ring-1 ring-inset ring-emerald-600/25 dark:text-emerald-300" : "bg-rose-500/10 text-rose-700 ring-1 ring-inset ring-rose-600/25 dark:text-rose-300"}`}>
                  {resultado.ok ? "✓ " : ""}{resultado.msg}
                </p>
              )}
            </div>
          )}
          {!termo && !pessoas.length && !ags.length && <p className={`px-2.5 pt-4 text-[13px] ${TXT_2}`}>Digite o e-mail de alguém da Zaeon para convidar.</p>}
        </div>

        <div className={`mt-2 flex items-center justify-between gap-3 border-t border-slate-200 pt-3 text-[12px] dark:border-white/10 ${TXT_MUDO}`}>
          <span>O convite chega no sino da pessoa.</span>
          <span><kbd className="rounded border border-slate-300 px-1 font-sans text-[11px] dark:border-white/20">Esc</kbd> fecha</span>
        </div>
      </div>
    </div>
  );
}
