/**
 * lib/mensagens/fixadaServidor.ts — #998 PR 2 (item 11): a mensagem fixada no topo da conversa (SERVER).
 * O canal guarda só QUAL é (Canal.fixadaId) e quem fixou; o texto sai da mensagem de agora — editada, a faixa acompanha;
 * apagada para todos (ou só para mim, ou antes do meu "apagar conversa"), a faixa some.
 */
import { prisma, agentesDoCanal, pessoas } from "@/lib/canal/server";
import type { FixadaWire } from "@/lib/canal/wire";
import { previaDaResposta } from "./acoes";

type CanalFixada = { id: string; ownerId: string; agentes?: string[]; fixadaId?: string | null; fixadaPor?: string | null };

export async function fixadaDoCanal(canal: CanalFixada, eu: string, desde: Date | null = null): Promise<FixadaWire | null> {
  if (!canal.fixadaId) return null;
  const m = await prisma.canalMensagem.findFirst({ where: { id: canal.fixadaId, canalId: canal.id } });
  if (!m || m.apagadaEm || (m.apagadaPara ?? []).includes(eu) || (desde && m.createdAt <= desde)) return null;
  const agente = m.autorTipo === "agente";
  const [gente, agentes] = await Promise.all([
    pessoas([...(agente ? [] : [m.autorId]), ...(canal.fixadaPor ? [canal.fixadaPor] : [])]),
    agente ? agentesDoCanal(canal.ownerId, canal.agentes ?? []) : Promise.resolve([]),
  ]);
  return {
    id: m.id, texto: previaDaResposta(m.texto),
    autorNome: agente ? agentes.find((a) => a.agentKey === m.autorId)?.nome ?? m.autorId : gente.get(m.autorId)?.nome ?? "Alguém",
    porId: canal.fixadaPor ?? null,
    porNome: (canal.fixadaPor && gente.get(canal.fixadaPor)?.nome) || "Alguém",
  };
}
