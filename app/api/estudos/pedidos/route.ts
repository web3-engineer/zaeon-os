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
import { MAX_PEDIDOS, paraCartao } from "@/lib/pedidos/pedidos";
import { nomeDaQuest } from "@/lib/pedidos/quests";
import { SLUG_PEDIDO } from "@/lib/pedidos/bloco";

export async function GET(req: Request) {
  const off = exigirPedidos(); if (off) return off;
  const u = await sessaoUsuario().catch(() => null);
  const linhas = await prisma.pedidoEstudo.findMany({ where: { status: "aberto" }, orderBy: { criadoEm: "desc" }, take: 200 });
  const ordem = [...linhas]
    .sort((a, b) => b.apoiadores.length - a.apoiadores.length || +b.criadoEm - +a.criadoEm)
    .slice(0, MAX_PEDIDOS);
  // ?pedido=<slug> (o link do cartão no chat): se está aberto e ficou fora da lista, entra no fim — o card do link aparece
  const noLink = new URL(req.url).searchParams.get("pedido");
  if (noLink && SLUG_PEDIDO.test(noLink) && !ordem.some((p) => p.slug === noLink)) {
    const p = await prisma.pedidoEstudo.findUnique({ where: { slug: noLink } }).catch(() => null);
    if (p && p.status === "aberto") ordem.push(p);
  }
  const gente = await pessoas(ordem.map((p) => p.autorId));
  return NextResponse.json({
    pedidos: ordem.map((p) => ({
      ...paraCartao(p, { autor: gente.get(p.autorId)?.nome ?? "Alguém", quest: nomeDaQuest(p.cursoId) }),
      apoiando: !!u && (p.autorId === u.id || p.apoiadores.includes(u.id)),
    })),
    podePedirNoChat: !!u && mensagensOn(),
    podeApoiar: !!u,
  }, { headers: { "Cache-Control": "no-store" } });
}
