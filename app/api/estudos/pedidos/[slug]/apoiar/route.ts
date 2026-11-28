/**
 * POST /api/estudos/pedidos/[slug]/apoiar — +1 num pedido de estudo aberto (P2, lib/pedidos/server `apoiar`).
 * Idempotente; quem pediu já conta. 401 anônimo · 404 inexistente/flag desligada · 409 pedido fechado.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario } from "@/lib/canal/server";
import { guard } from "@/src/lib/ratelimit";
import { exigirPedidos } from "@/lib/pedidos/flags";
import { SLUG_PEDIDO } from "@/lib/pedidos/bloco";
import { apoiar, type DbPedidos } from "@/lib/pedidos/server";

export async function POST(req: Request, { params }: { params: { slug: string } }) {
  const off = exigirPedidos(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!SLUG_PEDIDO.test(params.slug ?? "")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const rl = await guard(req, "pedidos-apoiar", "ai-light");
  if (!rl.ok) return rl.response;
  const r = await apoiar(prisma as unknown as DbPedidos, params.slug, u.id);
  if (!r.ok) return NextResponse.json({ error: r.code === "fechado" ? "Esse pedido já foi fechado." : "Not found" }, { status: r.code === "fechado" ? 409 : 404 });
  return NextResponse.json({ apoios: r.apoios, apoiando: r.apoiando });
}
