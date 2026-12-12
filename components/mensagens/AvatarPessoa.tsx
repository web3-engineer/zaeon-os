"use client";
/**
 * AvatarPessoa (#963) — a foto de uma pessoa (ou de um grupo) nas Mensagens, igual na lista, no topo da conversa, nas
 * bolhas e na "Nova conversa". Sem foto: a inicial num círculo colorido (a cor é fixa por pessoa — corDoAvatar), em vez
 * do círculo cinza com letra que deixava todo mundo igual. Grupo sem foto: "#".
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
