/**
 * lib/mensagens/aoVivo.server.ts — #978 PR 2 (item 13): manda o "chegou" para quem está na conversa (lib/mensagens/aoVivo).
 * Best-effort: sem Pusher ou com erro, não faz nada (a lista e o selo continuam perguntando de tempos em tempos).
 */
import { getPusher } from "@/lib/collab/realtime";
import { canalDaPessoa, EV_CHEGOU, quemAvisar } from "@/lib/mensagens/aoVivo";

/** o Pusher aceita até 100 canais por envio */
const POR_ENVIO = 100;

export type Disparar = (canais: string[], evento: string, dados: unknown) => Promise<unknown>;
const dispararPusher: Disparar = async (canais, evento, dados) => { const p = getPusher(); if (p) await p.trigger(canais, evento, dados); };

export async function avisarQueChegou(
  canal: { id: string; ownerId: string; membros?: readonly string[] | null; dmCom?: string | null },
  autorId: string | null,
  disparar: Disparar = dispararPusher,
): Promise<void> {
  const canais = quemAvisar(canal, autorId).map(canalDaPessoa);
  for (let i = 0; i < canais.length; i += POR_ENVIO) {
    try { await disparar(canais.slice(i, i + POR_ENVIO), EV_CHEGOU, { canalId: canal.id }); }
    catch (e) { console.error("[mensagens] aviso ao vivo falhou:", e); }
  }
}
