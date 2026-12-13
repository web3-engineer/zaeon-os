"use client";
/**
 * ListaConversas — a coluna da esquerda das Mensagens: busca, "Seus agentes", "Conversas" e "+ Nova conversa".
 * Cada linha: avatar, nome, prévia da última mensagem, hora e o selo de não lidas (lib/mensagens/lista).
 */
import AgentAvatar from "@/components/agents/AgentAvatar";
import type { ItemLista } from "@/lib/mensagens/lista";
import { BellOff } from "lucide-react";
import AvatarPessoa from "./AvatarPessoa";
import { estaOnline } from "@/lib/mensagens/presenca";
import { TXT, TXT_2, TXT_MUDO, VIDRO_CHIP, VIDRO_INPUT } from "@/lib/canal/vidro";

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const casaBusca = (titulo: string, busca: string) => !busca.trim() || semAcento(titulo).includes(semAcento(busca.trim()));

export function horaCurta(iso: string, agora = new Date()): string {
  const d = new Date(iso);
  const mesmoDia = d.toDateString() === agora.toDateString();
  if (mesmoDia) return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const ontem = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1);
  if (d.toDateString() === ontem.toDateString()) return "ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export const textoSelo = (n: number) => (n > 99 ? "99+" : String(n));

/** #963 PR 2: a bolinha verde de "online" no canto da foto (só conversa com pessoa) */
export function BolinhaOnline({ tam = 12 }: { tam?: number }) {
  return <span data-online="" role="img" aria-label="online" className="absolute bottom-0 right-0 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0b1220]" style={{ width: tam, height: tam }} />;
}

/** #963: "Toque para conversar" era palavra de celular; "Conversar" serve no celular e no computador */
export const CONVIDA_AGENTE = "Conversar";

/**
 * #963: a lista esmaece no topo e no pé em vez de cortar seco embaixo da busca (o item pela metade parecia defeito).
 * Também usada na conversa aberta.
 */
export const ESMAECER_BORDAS = {
  WebkitMaskImage: "linear-gradient(to bottom, transparent 0, #000 14px, #000 calc(100% - 18px), transparent 100%)",
  maskImage: "linear-gradient(to bottom, transparent 0, #000 14px, #000 calc(100% - 18px), transparent 100%)",
} as const;

function Linha({ item, ativo, onAbrir }: { item: ItemLista; ativo: boolean; onAbrir: () => void }) {
  return (
    <button
      type="button"
      onClick={onAbrir}
      aria-current={ativo ? "true" : undefined}
      className={`flex w-full min-h-[64px] items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors ${ativo ? "bg-blue-500/15 dark:bg-cyan-400/10" : "hover:bg-white/60 dark:hover:bg-white/[0.06]"}`}
    >
      <span className="relative shrink-0">
        {item.tipo === "agente"
          ? <AgentAvatar src={item.avatar} nome={item.titulo} size={44} agentId={item.chave} />
          : <AvatarPessoa src={item.avatar} nome={item.titulo} chave={item.chave} tam={44} grupo={item.tipo === "grupo"} />}
        {item.tipo === "pessoa" && estaOnline(item.vistoEm) && <BolinhaOnline />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={`truncate font-semibold ${TXT}`}>{item.titulo}</span>
          {item.ultima && <span className={`shrink-0 text-[11px] ${item.naoLidas ? "text-blue-600 dark:text-cyan-300" : TXT_MUDO}`}>{horaCurta(item.ultima.em)}</span>}
        </span>
        <span className="flex items-center justify-between gap-2">
          <span className={`truncate text-[13px] ${TXT_2}`}>
            {item.ultima ? `${item.tipo === "grupo" || item.ultima.autorNome === "Você" ? `${item.ultima.autorNome}: ` : ""}${item.ultima.texto}` : item.tipo === "agente" ? CONVIDA_AGENTE : ""}
          </span>
          {item.silenciada && <BellOff data-silenciada="" aria-label="silenciada" className={`h-3.5 w-3.5 shrink-0 ${TXT_MUDO}`} />}
          {item.naoLidas > 0 && (
            <span aria-label={`${item.naoLidas} não lidas`} className={`shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${item.silenciada ? "bg-slate-400/70 text-white dark:bg-white/25 dark:text-white" : "bg-blue-600 text-white dark:bg-cyan-400 dark:text-slate-900"}`}>
              {textoSelo(item.naoLidas)}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

export default function ListaConversas({ agentes, conversas, busca, onBusca, ativoId, ativoChave, onAbrir, onNova }: {
  agentes: ItemLista[];
  conversas: ItemLista[];
  busca: string;
  onBusca: (v: string) => void;
  ativoId: string | null;
  ativoChave: string | null;
  onAbrir: (item: ItemLista) => void;
  onNova: () => void;
}) {
  const ags = agentes.filter((a) => casaBusca(a.titulo, busca));
  const cvs = conversas.filter((c) => casaBusca(c.titulo, busca));
  const ativo = (i: ItemLista) => (i.id ? i.id === ativoId : i.chave === ativoChave);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="p-3">
        <input
          value={busca}
          onChange={(e) => onBusca(e.target.value)}
          placeholder="Buscar conversa"
          aria-label="Buscar conversa"
          className={`w-full rounded-full px-4 py-2.5 text-sm outline-none ${VIDRO_INPUT} ${TXT}`}
        />
      </div>
      <div data-lista-conversas="" className="min-h-0 flex-1 overflow-y-auto px-2 pb-3" style={ESMAECER_BORDAS}>
        {ags.length > 0 && <h3 className={`px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider ${TXT_MUDO}`}>Seus agentes</h3>}
        {ags.map((a) => <Linha key={`a:${a.chave}`} item={a} ativo={ativo(a)} onAbrir={() => onAbrir(a)} />)}
        <h3 className={`px-3 pb-1 pt-4 text-[11px] font-bold uppercase tracking-wider ${TXT_MUDO}`}>Conversas</h3>
        {cvs.map((c) => <Linha key={`c:${c.id}`} item={c} ativo={ativo(c)} onAbrir={() => onAbrir(c)} />)}
        {!cvs.length && !busca && <p className={`px-3 py-2 text-[13px] ${TXT_MUDO}`}>Ninguém ainda. Convide alguém pelo e-mail.</p>}
        <div className="px-1 pt-3">
          <button type="button" data-nova-conversa="" onClick={onNova} className={`w-full min-h-[44px] rounded-full px-4 text-sm font-semibold ${VIDRO_CHIP} ${TXT}`}>+ Nova conversa</button>
        </div>
      </div>
    </div>
  );
}
