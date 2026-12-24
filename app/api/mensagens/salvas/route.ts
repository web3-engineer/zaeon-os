/**
 * GET /api/mensagens/salvas — #991 PR 2 (item 7): as mensagens que EU salvei, da mais nova para a mais velha.
 * Só das conversas que eu ainda leio; a apagada (para todos ou só para mim) sai. A tela põe o nome da conversa
 * (ela já tem a lista) e o "Ir até ela". Flag MENSAGENS.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, agentesDoCanal, pessoas, paraWire } from "@/lib/canal/server";
import { podeLer } from "@/lib/canal/gate";
import { exigirMensagens } from "@/lib/mensagens/flags";
import { semFotoEmbutida } from "@/lib/canal/aviso";

export const MAX_SALVAS = 100;
const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  const off = exigirMensagens(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return json({ error: "Unauthorized" }, 401);
  // as minhas conversas primeiro: a busca das salvas usa o índice por conversa (canalId) em vez de olhar todas
  const canais = (await prisma.canal.findMany({ where: { OR: [{ ownerId: u.id }, { membros: { has: u.id } }, { dmCom: u.id }] } }))
    .filter((c) => podeLer(c, u.id));
  if (!canais.length) return json({ salvas: [], eu: u.id });
  const linhas = (await prisma.canalMensagem.findMany({
    where: { canalId: { in: canais.map((c) => c.id) }, salvaPor: { has: u.id } },
    orderBy: { createdAt: "desc" },
    take: MAX_SALVAS,
  })).filter((m) => !m.apagadaEm && !(m.apagadaPara ?? []).includes(u.id)); // no Mongo, "apagadaEm: null" não acha o campo ausente
  const [agentes, gente] = await Promise.all([
    agentesDoCanal(u.id, [...new Set(canais.flatMap((c) => c.agentes ?? []))]),
    pessoas(linhas.filter((m) => m.autorTipo !== "agente").map((m) => m.autorId)),
  ]);
  return json({ salvas: linhas.map((m) => semFotoEmbutida({ ...paraWire(m, gente, agentes), salva: true })), eu: u.id });
}
