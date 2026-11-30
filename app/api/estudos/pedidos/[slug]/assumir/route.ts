/**
 * POST /api/estudos/pedidos/[slug]/assumir — assumir um pedido de estudo aberto (P4): só quem concluiu a trilha do
 * pedido (QuestProva, P3); fica com a pessoa por 14 dias (lib/pedidos/server assumir).
 * 401 anônimo · 404 inexistente/flag desligada · 403 não concluiu a trilha / pedido sem trilha · 409 já assumido/fechado.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario } from "@/lib/canal/server";
import { guard } from "@/src/lib/ratelimit";
import { exigirPedidos } from "@/lib/pedidos/flags";
import { exigirPublicacao } from "@/lib/publicacao/flags";
import { SLUG_PEDIDO } from "@/lib/pedidos/bloco";
import { assumir, type DbPedidos } from "@/lib/pedidos/server";
import { modulosDaTrilha } from "@/lib/publicacao/server";
import { aprovadosDe, type DbQuest } from "@/lib/quest/server";

const MSG: Record<string, [number, string]> = {
  nao_existe: [404, "Not found"],
  nao_elegivel: [403, "Conclua a trilha deste tema para assumir o pedido."],
  sem_trilha: [403, "Este pedido ainda não tem trilha — ninguém pode assumir por enquanto."],
  ja_assumido: [409, "Alguém já assumiu este pedido."],
  fechado: [409, "Este pedido já foi fechado."],
};

export async function POST(req: Request, { params }: { params: { slug: string } }) {
  const off = exigirPedidos() ?? exigirPublicacao(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!SLUG_PEDIDO.test(params.slug ?? "")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const rl = await guard(req, "pedidos-assumir", "ai-light");
  if (!rl.ok) return rl.response;
  const elegivelPara = async (cursoId: string) => {
    const nos = modulosDaTrilha(cursoId) ?? [];
    const feitos = await aprovadosDe(prisma as unknown as DbQuest, u.id, cursoId);
    return nos.length > 0 && nos.every((n) => feitos.has(n.id));
  };
  const r = await assumir(prisma as unknown as DbPedidos, params.slug, u.id, elegivelPara);
  if (r.ok) return NextResponse.json({ assumidoAte: r.assumidoAte.toISOString() });
  const [status, error] = MSG[r.code];
  return NextResponse.json({ error }, { status });
}
