/**
 * GET /api/estudos/pedidos — os PEDIDOS DE ESTUDO abertos (P2, lib/pedidos), pro Marketplace: os mais apoiados
 * primeiro, até 60. Qualquer um lê (anônimo também); `apoiando` diz se EU já apoio; `podePedirNoChat` = posso usar
 * "Pedir um estudo" (logado e com as Mensagens ligadas — é lá que o agente registra o pedido).
 * Não há POST de criar: o pedido nasce só pela ferramenta `pedir_estudo` do agente (lib/pedidos/tool).
 * Flag PEDIDOS_ESTUDO (404 desligada).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, pessoas } from "@/lib/canal/server";
import { exigirPedidos } from "@/lib/pedidos/flags";
import { mensagensOn } from "@/lib/mensagens/flags";
import { paraCartao } from "@/lib/pedidos/pedidos";
import { nomeDaQuest } from "@/lib/pedidos/quests";

export const MAX_PEDIDOS = 60;

export async function GET() {
  const off = exigirPedidos(); if (off) return off;
  const u = await sessaoUsuario().catch(() => null);
  const linhas = await prisma.pedidoEstudo.findMany({ where: { status: "aberto" }, orderBy: { criadoEm: "desc" }, take: 200 });
  const ordem = [...linhas]
    .sort((a, b) => b.apoiadores.length - a.apoiadores.length || +b.criadoEm - +a.criadoEm)
    .slice(0, MAX_PEDIDOS);
  const gente = await pessoas(ordem.map((p) => p.autorId));
  return NextResponse.json({
    pedidos: ordem.map((p) => ({
      ...paraCartao(p, { autor: gente.get(p.autorId)?.nome ?? "Alguém", quest: nomeDaQuest(p.cursoId) }),
      apoiando: !!u && (p.autorId === u.id || p.apoiadores.includes(u.id)),
    })),
    podePedirNoChat: !!u && mensagensOn(),
  }, { headers: { "Cache-Control": "no-store" } });
}
