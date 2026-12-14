"use client";
/**
 * AvatarPessoa (#963) — a foto de uma pessoa (ou de um grupo) nas Mensagens, igual na lista, no topo da conversa, nas
 * bolhas e na "Nova conversa". Sem foto: a inicial num círculo colorido (a cor é fixa por pessoa — corDoAvatar), em vez
 * do círculo cinza com letra que deixava todo mundo igual. Grupo sem foto: "#".
 * #968: AvatarGrupo — as fotos de 2 membros, uma sobre a outra. #972: com os agentes do grupo; sem ninguém, o ícone.
 */
import { Users } from "lucide-react";
import AgentAvatar from "@/components/agents/AgentAvatar";
import { corDoAvatar } from "@/lib/canal/vidro";

export default function AvatarPessoa({ src, nome, chave, tam, grupo = false }: {
  src: string | null | undefined;
  nome: string;
  /** o que fixa a cor (id da pessoa ou do grupo) */
  chave: string;
  /** em px */
  tam: number;
  grupo?: boolean;
}) {
  const estilo = { width: tam, height: tam };
  if (src) return <img src={src} alt="" className="shrink-0 rounded-full object-cover" style={estilo} />;
  const letra = grupo ? "#" : nome.trim()[0]?.toUpperCase() ?? "?";
  return (
    <span aria-hidden data-avatar-sem-foto="" className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${corDoAvatar(chave || nome)}`}
      style={{ ...estilo, fontSize: Math.round(tam * 0.4) }}>{letra}</span>
  );
}

type Foto = { chave: string; nome: string; avatar: string | null };

/** #972: o ícone de grupo, sempre na cor da Zaeon (o "#" de cor sorteada parecia um defeito, um de cada cor) */
function IconeGrupo({ tam }: { tam: number }) {
  return (
    <span aria-hidden data-icone-grupo="" className="flex shrink-0 items-center justify-center rounded-full bg-cyan-700 text-white dark:bg-cyan-700" style={{ width: tam, height: tam }}>
      <Users style={{ width: Math.round(tam * 0.46), height: Math.round(tam * 0.46) }} />
    </span>
  );
}

const umaFoto = (f: Foto & { agente: boolean }, tam: number) => f.agente
  ? <AgentAvatar src={f.avatar} nome={f.nome} size={tam} agentId={f.chave} />
  : <AvatarPessoa src={f.avatar} nome={f.nome} chave={f.chave} tam={tam} />;

/**
 * #968: as fotos de 2 membros, uma sobre a outra.
 * #972: os agentes do grupo também entram (depois das pessoas). Com 1 só, a foto dele com o ícone de grupo no canto
 * (para não parecer conversa privada); sem ninguém, o ícone de grupo.
 */
export function AvatarGrupo({ membros, agentes, tam }: {
  membros: readonly Foto[] | undefined;
  agentes?: readonly Foto[];
  /** mantidos por compatibilidade com quem chama */
  nome?: string;
  chave?: string;
  tam: number;
}) {
  const fotos = [...(membros ?? []).map((m) => ({ ...m, agente: false })), ...(agentes ?? []).map((a) => ({ ...a, agente: true }))];
  if (!fotos.length) return <IconeGrupo tam={tam} />;
  if (fotos.length === 1) {
    const selo = Math.max(14, Math.round(tam * 0.42));
    return (
      <span data-avatar-grupo="" aria-hidden className="relative flex shrink-0" style={{ width: tam, height: tam }}>
        {umaFoto(fotos[0], tam)}
        <span className="absolute -bottom-0.5 -right-0.5 flex rounded-full ring-2 ring-white dark:ring-[#0b1220]"><IconeGrupo tam={selo} /></span>
      </span>
    );
  }
  const p = Math.round(tam * 0.68);
  return (
    <span data-avatar-grupo="" aria-hidden className="relative block shrink-0" style={{ width: tam, height: tam }}>
      {fotos.slice(0, 2).map((m, i) => (
        <span key={`${m.agente ? "a" : "p"}:${m.chave}`} className="absolute flex rounded-full ring-2 ring-white dark:ring-[#0b1220]" style={i ? { right: 0, bottom: 0 } : { left: 0, top: 0 }}>
          {umaFoto(m, p)}
        </span>
      ))}
    </span>
  );
}
