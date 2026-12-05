/** GET /api/coletivo → { salas } (as minhas) · POST { titulo, topico } → { ok, id } (o dono é quem está logado) */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { entrarNoColetivo, falhaColetivo } from "@/lib/coletivo/rota";
import { criarSala, listarSalas } from "@/lib/coletivo/server";
import { dbColetivo, depsReais } from "@/lib/coletivo/reais";

export async function GET(req: Request) {
  const e = await entrarNoColetivo(req, "ler");
  if ("response" in e) return e.response;
  return NextResponse.json({ salas: await listarSalas(dbColetivo(), e.userId) });
}

export async function POST(req: Request) {
  const e = await entrarNoColetivo(req, "criar", "ai-heavy");
  if ("response" in e) return e.response;
  const body = await req.json().catch(() => ({}));
  const r = await criarSala(dbColetivo(), { ownerId: e.userId, titulo: body?.titulo, topico: body?.topico }, depsReais());
  return r.ok ? NextResponse.json({ ok: true, id: r.id }, { status: 201 }) : falhaColetivo(r.reason);
}
