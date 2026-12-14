"use client";
/**
 * AvatarPessoa (#963) — a foto de uma pessoa (ou de um grupo) nas Mensagens, igual na lista, no topo da conversa, nas
 * bolhas e na "Nova conversa". Sem foto: a inicial num círculo colorido (a cor é fixa por pessoa — corDoAvatar), em vez
 * do círculo cinza com letra que deixava todo mundo igual. Grupo sem foto: "#".
 * #968: AvatarGrupo — as fotos de 2 membros, uma sobre a outra (o "#" só quando o grupo ainda não tem 2).
 */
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

export function AvatarGrupo({ membros, nome, chave, tam }: {
  membros: readonly { chave: string; nome: string; avatar: string | null }[] | undefined;
  nome: string;
  chave: string;
  tam: number;
}) {
  if (!membros || membros.length < 2) return <AvatarPessoa src={null} nome={nome} chave={chave} tam={tam} grupo />;
  const p = Math.round(tam * 0.68);
  return (
    <span data-avatar-grupo="" aria-hidden className="relative block shrink-0" style={{ width: tam, height: tam }}>
      {membros.slice(0, 2).map((m, i) => (
        <span key={m.chave} className="absolute rounded-full ring-2 ring-white dark:ring-[#0b1220]" style={i ? { right: 0, bottom: 0 } : { left: 0, top: 0 }}>
          <AvatarPessoa src={m.avatar} nome={m.nome} chave={m.chave} tam={p} />
        </span>
      ))}
    </span>
  );
}
