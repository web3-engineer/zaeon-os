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
import { publicacaoOn } from "@/lib/publicacao/ligada";
import { soltarVencidos, type DbPedidos } from "@/lib/pedidos/server";
import { modulosDaTrilha } from "@/lib/publicacao/server";
import { aprovadosDe, type DbQuest } from "@/lib/quest/server";

export async function GET(req: Request) {
  const off = exigirPedidos(); if (off) return off;
  const u = await sessaoUsuario().catch(() => null);
  // P4 (publicar com selo ligado): pedidos ASSUMIDOS também aparecem; prazo vencido volta a aberto antes de listar
  const p4 = publicacaoOn();
  if (p4) await soltarVencidos(prisma as unknown as DbPedidos).catch(() => undefined);
  const linhas = await prisma.pedidoEstudo.findMany({ where: { status: p4 ? { in: ["aberto", "assumido"] } : "aberto" }, orderBy: { criadoEm: "desc" }, take: 200 });
  const ordem = [...linhas]
    .sort((a, b) => b.apoiadores.length - a.apoiadores.length || +b.criadoEm - +a.criadoEm)
    .slice(0, MAX_PEDIDOS);
  // ?pedido=<slug> (o link do cartão no chat): se está aberto e ficou fora da lista, entra no fim — o card do link aparece
  const noLink = new URL(req.url).searchParams.get("pedido");
  if (noLink && SLUG_PEDIDO.test(noLink) && !ordem.some((p) => p.slug === noLink)) {
    const p = await prisma.pedidoEstudo.findUnique({ where: { slug: noLink } }).catch(() => null);
    if (p && (p.status === "aberto" || (p4 && p.status === "assumido"))) ordem.push(p);
  }
  const gente = await pessoas([...ordem.map((p) => p.autorId), ...ordem.flatMap((p) => (p.responsavelId ? [p.responsavelId] : []))]);
  // P4: posso assumir? só com a trilha do pedido concluída (uma checagem por trilha distinta)
  const elegivelEm = new Map<string, boolean>();
  if (p4 && u) {
    for (const c of new Set(ordem.flatMap((p) => (p.status === "aberto" && p.cursoId ? [p.cursoId] : [])))) {
      const nos = modulosDaTrilha(c) ?? [];
      const feitos = await aprovadosDe(prisma as unknown as DbQuest, u.id, c);
      elegivelEm.set(c, nos.length > 0 && nos.every((n) => feitos.has(n.id)));
    }
  }
  return NextResponse.json({
    pedidos: ordem.map((p) => ({
      ...paraCartao(p, { autor: gente.get(p.autorId)?.nome ?? "Alguém", quest: nomeDaQuest(p.cursoId) }),
      apoiando: !!u && (p.autorId === u.id || p.apoiadores.includes(u.id)),
      ...(p4 ? {
        podeAssumir: !!u && p.status === "aberto" && !!p.cursoId && !!elegivelEm.get(p.cursoId),
        assumidoPorMim: !!u && p.status === "assumido" && p.responsavelId === u.id,
        ...(p.status === "assumido" ? { responsavel: gente.get(p.responsavelId ?? "")?.nome ?? "Alguém", assumidoAte: p.assumidoAte ? new Date(p.assumidoAte).toISOString() : null } : {}),
      } : {}),
    })),
    podePedirNoChat: !!u && mensagensOn(),
    podeApoiar: !!u,
  }, { headers: { "Cache-Control": "no-store" } });
}
