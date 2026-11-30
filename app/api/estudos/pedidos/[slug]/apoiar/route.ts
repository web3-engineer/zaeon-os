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

/** CSRF: um POST de navegador traz `Origin`; tem que ser o nosso host (o que o Caddy repassa em x-forwarded-host). */
function mesmaOrigem(req: Request): boolean {
  const origem = req.headers.get("origin");
  if (!origem) return true;   // não é navegador (fetch do servidor, curl): o cookie de sessão SameSite já barra o resto
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  try { return new URL(origem).host === host; } catch { return false; }
}

export async function POST(req: Request, { params }: { params: { slug: string } }) {
  const off = exigirPedidos(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!SLUG_PEDIDO.test(params.slug ?? "")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!mesmaOrigem(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const rl = await guard(req, "pedidos-apoiar", "ai-light");
  if (!rl.ok) return rl.response;
  const r = await apoiar(prisma as unknown as DbPedidos, params.slug, u.id);
  if (!r.ok) return NextResponse.json({ error: r.code === "fechado" ? "Esse pedido já foi fechado." : "Not found" }, { status: r.code === "fechado" ? 409 : 404 });
  return NextResponse.json({ apoios: r.apoios, apoiando: r.apoiando });
}
