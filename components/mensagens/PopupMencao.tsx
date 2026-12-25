"use client";
/**
 * PopupMencao — #991 PR 2 (item 8): digitou "@" no grupo → a lista de quem está nele (pessoas e agentes), filtrada pelo
 * que vem depois do @. ↑/↓ escolhe, Enter ou Tab põe, Esc fecha; tocar também põe (como no Slack, Discord e WhatsApp).
 * O teclado fica no campo (aria-activedescendant): quem digita não perde o lugar.
 */
import AgentAvatar from "@/components/agents/AgentAvatar";
import { TXT, TXT_MUDO, VIDRO_POPOVER_SOLIDO } from "@/lib/canal/vidro";
import AvatarPessoa from "./AvatarPessoa";

export type Mencionavel = { tipo: "pessoa" | "agente"; id: string; nome: string; avatar: string | null };

/** quem aparece para o que foi digitado depois do @ (começo do nome primeiro; sem acento e sem maiúscula) */
export function filtrarMencionaveis(todos: readonly Mencionavel[], busca: string, max = 8): Mencionavel[] {
  const n = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const b = n(busca);
  const com = todos.filter((t) => !b || n(t.nome).includes(b));
  return [...com.filter((t) => n(t.nome).startsWith(b)), ...com.filter((t) => !n(t.nome).startsWith(b))].slice(0, max);
}

export const idDaOpcaoMencao = (i: number) => `mencao-opcao-${i}`;

export default function PopupMencao({ opcoes, ativa, onEscolher, onPassar }: {
  opcoes: readonly Mencionavel[];
  ativa: number;
  onEscolher: (m: Mencionavel) => void;
  onPassar: (i: number) => void;
}) {
  if (!opcoes.length) return null;
  return (
    <ul id="mencao-lista" role="listbox" aria-label="Mencionar alguém" data-popup-mencao=""
      className={`absolute bottom-full left-3 right-3 z-30 mb-2 max-h-[min(300px,45vh)] overflow-y-auto rounded-2xl p-1.5 sm:right-auto sm:w-[300px] ${VIDRO_POPOVER_SOLIDO}`}>
      {opcoes.map((o, i) => (
        <li key={`${o.tipo}-${o.id}`} id={idDaOpcaoMencao(i)} role="option" aria-selected={i === ativa} aria-label={`${o.nome}, ${o.tipo}`}
          // mousedown: escolhe antes de o campo perder o foco
          onMouseDown={(e) => { e.preventDefault(); onEscolher(o); }} onMouseEnter={() => onPassar(i)}
          className={`flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl px-2 ${i === ativa ? "bg-cyan-500/10 dark:bg-cyan-300/10" : ""}`}>
          {o.tipo === "agente" ? <AgentAvatar src={o.avatar} nome={o.nome} size={28} agentId={o.id} decorativa /> : <span aria-hidden><AvatarPessoa src={o.avatar} nome={o.nome} chave={o.id} tam={28} /></span>}
          <span className={`min-w-0 flex-1 truncate text-[14px] font-semibold ${TXT}`}>{o.nome}</span>
          <span className={`shrink-0 text-[11px] ${TXT_MUDO}`}>{o.tipo === "agente" ? "agente" : "pessoa"}</span>
        </li>
      ))}
    </ul>
  );
}
