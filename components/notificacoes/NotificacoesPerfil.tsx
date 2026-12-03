"use client";
/**
 * NotificacoesPerfil — a lista completa de convites e notificações na aba Perfil (#914), embaixo do card Nível,
 * com o vidro dos cards Nome / Curso / Nível. Abrir o Perfil conta como "visto" (o selo passa a contar só os pendentes).
 */
import { useEffect } from "react";
import { useNotificacoes } from "./NotificacoesProvider";
import ListaNotificacoes from "./ListaNotificacoes";

export default function NotificacoesPerfil() {
  const { contador, itens, marcarVisto } = useNotificacoes();
  const pendentes = itens.filter((n) => n.acao).length;
  // só grava "visto" quando há novidade além dos pendentes (não faz POST a cada visita)
  useEffect(() => { if (contador > pendentes) marcarVisto(); }, [contador, pendentes, marcarVisto]);
  return (
    <section aria-label="Convites e notificações" data-tour="perfil-notificacoes"
      className="border px-3 py-2.5 rounded-2xl backdrop-blur-md shadow-lg bg-white/60 dark:bg-black/30 border-cyan-300/40 dark:border-cyan-400/20">
      <ListaNotificacoes />
    </section>
  );
}
