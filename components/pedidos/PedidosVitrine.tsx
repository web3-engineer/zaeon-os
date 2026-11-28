"use client";
/**
 * PedidosVitrine — a aba "Pedidos" do Marketplace (P2): os pedidos de estudo abertos como cards "procura-se", com
 * Apoiar (+1) e "Pedir um estudo" (abre a conversa com a Aura nas Mensagens, já escrita). O estado vem de
 * `usePedidosVitrine` (o Marketplace usa o mesmo pra saber se mostra a aba: 404 = flag desligada).
 */
import { useCallback, useEffect, useState } from "react";
import CartaoPedido from "./CartaoPedido";
import type { CartaoPedido as Cartao } from "@/lib/pedidos/pedidos";
import { pedirAberturaDeConversa } from "@/lib/mensagens/abrirConversa";

export type PedidoNaVitrine = Cartao & { apoiando: boolean };
export type EstadoPedidos = {
  pronto: boolean; ligado: boolean; pedidos: PedidoNaVitrine[]; podePedirNoChat: boolean;
  apoiar: (slug: string) => Promise<void>;
};

export function usePedidosVitrine(): EstadoPedidos {
  const [estado, setEstado] = useState({ pronto: false, ligado: false, pedidos: [] as PedidoNaVitrine[], podePedirNoChat: false });
  useEffect(() => {
    let vivo = true;
    (async () => {
      const r = await fetch("/api/estudos/pedidos").catch(() => null);
      if (!vivo) return;
      if (!r?.ok) { setEstado((e) => ({ ...e, pronto: true, ligado: false })); return; }
      const j = await r.json().catch(() => null);
      if (vivo) setEstado({ pronto: true, ligado: true, pedidos: j?.pedidos ?? [], podePedirNoChat: !!j?.podePedirNoChat });
    })();
    return () => { vivo = false; };
  }, []);
  const apoiar = useCallback(async (slug: string) => {
    let antes: PedidoNaVitrine | undefined;
    setEstado((e) => ({ ...e, pedidos: e.pedidos.map((p) => (p.slug === slug ? ((antes = p), { ...p, apoiando: true, apoios: p.apoios + 1 }) : p)) }));
    const r = await fetch(`/api/estudos/pedidos/${slug}/apoiar`, { method: "POST" }).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    setEstado((e) => ({
      ...e,
      pedidos: e.pedidos.map((p) => (p.slug !== slug ? p : j ? { ...p, apoios: j.apoios, apoiando: j.apoiando } : antes ?? p)),
    }));
  }, []);
  return { ...estado, apoiar };
}

export default function PedidosVitrine({ estado, destaque }: { estado: EstadoPedidos; destaque?: string | null }) {
  useEffect(() => {
    if (!destaque || !estado.pedidos.length) return;
    document.getElementById(`pedido-${destaque}`)?.scrollIntoView?.({ block: "center" });
  }, [destaque, estado.pedidos.length]);

  return (
    <section className="mt-2">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-sky-100/75">Estudos que alguém quer e ainda não existem. Apoie os que você também quer — quem completar a trilha do tema pode publicar com selo.</p>
        {estado.podePedirNoChat && (
          <button type="button" onClick={() => pedirAberturaDeConversa({ agentKey: "aura", texto: "Quero pedir um estudo sobre " })}
            className="min-h-11 rounded-xl border border-cyan-300 bg-cyan-300/15 px-4 text-sm font-semibold text-white hover:bg-cyan-300/25">
            Pedir um estudo
          </button>
        )}
      </div>
      {!estado.pronto ? <p className="text-sm text-sky-100/60">Carregando pedidos…</p>
        : !estado.pedidos.length ? <p className="text-sm text-sky-100/70">Nenhum pedido aberto ainda. Peça o primeiro.</p>
        : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {estado.pedidos.map((p) => (
              <CartaoPedido key={p.slug} c={p} apoiando={p.apoiando} destaque={p.slug === destaque} onApoiar={() => { void estado.apoiar(p.slug); }} />
            ))}
          </div>
        )}
    </section>
  );
}
