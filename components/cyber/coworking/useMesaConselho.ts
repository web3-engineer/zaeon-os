"use client";
/**
 * useMesaConselho — o estado da MESA DO CONSELHO (fatia "conselho" do coworking vivo), de duas fontes:
 *  1) DE VERDADE: o evento `verificacao` no canal do estudo em foco (`presence-estudo-<id>`, com a autorização da rota
 *     do próprio estudo). O motor que emite esse evento ainda não está na main: até lá este canal fica calado;
 *  2) DEMONSTRAÇÃO: um debate de exemplo tocado aqui mesmo (lib/cyber/coworking/mesaConselho `roteiroDemo`).
 * Um evento de verdade sempre tira a mesa da demonstração. Tudo o que chega passa por `eventoLimpo`.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { EVENTO_VERIFICACAO, eventoLimpo, mesaVazia, reduzirMesa, roteiroDemo, type EstadoMesa } from "@/lib/cyber/coworking/mesaConselho";

/** assina os eventos de um estudo; devolve como parar. Injetável (a prévia e os testes não têm Pusher). */
export type AssinarVerificacao = (estudoId: string, ao: (payload: unknown) => void) => () => void;
const ID = /^[a-f0-9]{24}$/i;
const assinarPusher: AssinarVerificacao = (estudoId, ao) => {
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY, cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  if (!key || !cluster || !ID.test(estudoId)) return () => undefined;
  let vivo = true, p: { subscribe(n: string): { bind(ev: string, f: (x: unknown) => void): void }; disconnect(): void } | null = null;
  void import("pusher-js").then(({ default: Pusher }) => {
    if (!vivo) return;
    p = new Pusher(key, { cluster, channelAuthorization: { endpoint: `/api/estudo/${estudoId}/pusher-auth`, transport: "ajax" } });
    p.subscribe(`presence-estudo-${estudoId}`).bind(EVENTO_VERIFICACAO, (x: unknown) => { if (vivo) ao(x); });
  }).catch(() => undefined);
  return () => { vivo = false; p?.disconnect(); };
};

export function useMesaConselho(o: { ligado: boolean; /** o estudo em foco (o último aberto pela nave) */ estudoId: string | null; assinar?: AssinarVerificacao }) {
  const [mesa, setMesa] = useState<EstadoMesa>(mesaVazia);
  const [demo, setDemo] = useState(false);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null), emDemo = useRef(false);
  const pararDemo = useCallback(() => { if (relogio.current) clearTimeout(relogio.current); relogio.current = null; emDemo.current = false; }, []);
  // a fonte de verdade: o canal do estudo em foco
  const assinar = o.assinar ?? assinarPusher;
  useEffect(() => {
    if (!o.ligado || !o.estudoId) return;
    return assinar(o.estudoId, (payload) => {
      const e = eventoLimpo(payload); if (!e) return;
      const eraDemo = emDemo.current; pararDemo(); setDemo(false);
      setMesa((m) => reduzirMesa(eraDemo ? mesaVazia() : m, e));
    });
  }, [o.ligado, o.estudoId, assinar, pararDemo]);
  /** toca a demonstração do começo (um clique da pessoa no painel) */
  const tocarDemo = useCallback(() => {
    if (!o.ligado) return;
    pararDemo(); emDemo.current = true; setDemo(true); setMesa(mesaVazia());
    const passos = roteiroDemo(); let i = 0;
    const proximo = () => {
      const p = passos[i++]; if (!p || !emDemo.current) { relogio.current = null; return; }
      relogio.current = setTimeout(() => { if (!emDemo.current) return; setMesa((m) => reduzirMesa(m, p.evento)); proximo(); }, p.espera);
    };
    proximo();
  }, [o.ligado, pararDemo]);
  useEffect(() => pararDemo, [pararDemo]);
  return { mesa, demo, tocarDemo, /** a demonstração ainda está correndo? */ tocando: demo && mesa.fase !== "fim" };
}
