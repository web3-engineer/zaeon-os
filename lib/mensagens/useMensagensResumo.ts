"use client";
/**
 * lib/mensagens/useMensagensResumo.ts — o selo de não lidas da aba Mensagens na sidebar do lab. A mesma resposta diz se
 * a flag MENSAGENS está ligada ({ ligado: false } — ou 404, de um servidor antigo — = desligada → a aba nem aparece, e o
 * hook para de perguntar). Atualiza a cada
 * minuto e quando a janela volta ao foco.
 */
import { useEffect, useRef, useState } from "react";
import PusherClient from "pusher-js";
import { canalDaPessoa, EV_CHEGOU, EV_CHEGOU_JANELA } from "@/lib/mensagens/aoVivo";

export const INTERVALO_RESUMO_MS = 60_000;
/**
 * #978 (item 3): uma conversa acabou de ser lida (o POST /lida deu certo) → o selo da sidebar pergunta de novo na hora.
 * Antes só perguntava a cada minuto, e o "1" ficava até 60 s depois de a lista já ter zerado.
 */
export const EV_MENSAGENS_LIDAS = "zaeon:mensagens-lidas";
/**
 * #978 PR 2 (item 12): com `lidas`, o selo tira esse número NA HORA (otimista, como no WhatsApp) e não pergunta ao
 * servidor — o cursor ainda não foi gravado, e a resposta traria o número antigo de volta. Sem `lidas` (o POST /lida
 * deu certo), pergunta de novo e fica o número do servidor.
 */
export const avisarQueLeu = (lidas?: number): void => {
  try {
    window.dispatchEvent(lidas === undefined ? new Event(EV_MENSAGENS_LIDAS) : new CustomEvent(EV_MENSAGENS_LIDAS, { detail: { lidas } }));
  } catch { /* ignore */ }
};

/**
 * #986 (achado X): a conversa que está na tela e sendo lida (aberta, aba visível, no fim). Chegou mensagem NELA → o selo
 * não pergunta ao servidor na hora (o cursor de leitura ainda não foi gravado, e o "1" piscava no título e na barra
 * lateral por alguns segundos). A Conversa grava o cursor e avisa (`avisarQueLeu`), e aí o selo pergunta.
 */
let naTela: { id: string; lendo: () => boolean } | null = null;
export function registrarConversaNaTela(id: string, lendo: () => boolean): () => void {
  const r = { id, lendo };
  naTela = r;
  return () => { if (naTela === r) naTela = null; };
}
export const estaLendoAgora = (canalId: unknown): boolean => !!naTela && typeof canalId === "string" && naTela.id === canalId && naTela.lendo();

export type ResumoMensagens = { ligado: boolean; naoLidas: number; /** já sabe se a flag está ligada (200 ou 404) */ pronto: boolean };

/** `?tab=mensagens` (link, aba lembrada) com a flag DESLIGADA → a aba não abre. Antes do resumo responder, não barra. */
export const abaMensagensBarrada = (aba: string, r: Pick<ResumoMensagens, "ligado" | "pronto">): boolean => aba === "mensagens" && r.pronto && !r.ligado;

export function useMensagensResumo(): ResumoMensagens {
  const [estado, setEstado] = useState<ResumoMensagens>({ ligado: false, naoLidas: 0, pronto: false });
  const desligada = useRef(false);
  /** #978 PR 2 (item 13): quem sou eu (vem no resumo) — para entrar no meu canal ao vivo */
  const [eu, setEu] = useState<string | null>(null);
  const perguntarRef = useRef<() => Promise<void>>(async () => undefined);

  useEffect(() => {
    let vivo = true;
    const perguntar = async () => {
      if (desligada.current) return;
      // #963 PR 2: aba escondida também pergunta o selo, mas não conta como "online"
      const fundo = typeof document !== "undefined" && document.visibilityState === "hidden" ? "&fundo=1" : "";
      const r = await fetch(`/api/mensagens?resumo=2${fundo}`).catch(() => null);
      if (!vivo || !r) return;
      if (r.status === 404) { desligada.current = true; setEstado({ ligado: false, naoLidas: 0, pronto: true }); return; }
      if (!r.ok) return;   // 401/500: mantém o que tinha
      const j = await r.json().catch(() => null);
      if (!vivo) return;
      if (j?.ligado === false) { desligada.current = true; setEstado({ ligado: false, naoLidas: 0, pronto: true }); return; }
      setEstado({ ligado: true, naoLidas: Number(j?.naoLidas) || 0, pronto: true });
      if (typeof j?.eu === "string") setEu(j.eu);
    };
    perguntarRef.current = perguntar;
    void perguntar();
    const t = setInterval(() => { void perguntar(); }, INTERVALO_RESUMO_MS);
    const foco = () => { void perguntar(); };
    const leu = (e: Event) => {
      const lidas = (e as CustomEvent<{ lidas?: number } | null>).detail?.lidas;
      if (typeof lidas !== "number") { void perguntar(); return; }
      if (lidas > 0) setEstado((s) => (s.ligado ? { ...s, naoLidas: Math.max(0, s.naoLidas - lidas) } : s));
    };
    window.addEventListener("focus", foco);
    window.addEventListener(EV_MENSAGENS_LIDAS, leu);
    return () => { vivo = false; clearInterval(t); window.removeEventListener("focus", foco); window.removeEventListener(EV_MENSAGENS_LIDAS, leu); };
  }, []);

  // #978 PR 2 (item 13): chegou mensagem numa conversa minha → o selo pergunta na hora e a lista (se aberta) recarrega.
  // Sem as chaves do Pusher, fica no intervalo de sempre.
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_PUSHER_KEY, cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
    if (!eu || !key || !cluster) return;
    let p: PusherClient | null = null;
    try {
      p = new PusherClient(key, { cluster, channelAuthorization: { endpoint: "/api/canal/pusher-auth", transport: "ajax" } });
      p.subscribe(canalDaPessoa(eu)).bind(EV_CHEGOU, (d?: { canalId?: string }) => {
        if (!estaLendoAgora(d?.canalId)) void perguntarRef.current();
        try { window.dispatchEvent(new Event(EV_CHEGOU_JANELA)); } catch { /* ignore */ }
      });
    } catch { /* sem tempo real: fica o intervalo */ }
    return () => { try { p?.unsubscribe(canalDaPessoa(eu)); p?.disconnect(); } catch { /* ignore */ } };
  }, [eu]);

  return estado;
}
