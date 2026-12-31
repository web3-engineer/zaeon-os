/**
 * /api/estudo/[id]/chamada — o link de convite do estudo ("Chamar seus amigos pra estudar").
 * POST { trocar? }   → só o dono: { url } (o caminho do link; `trocar` invalida os links já mandados).
 * PUT  { convite }   → quem abriu o link, logado: entra como leitor → { ok, estudoId, titulo }.
 * Sem sessão = 401; outra origem = 403 (CSRF); convite que não vale ou estudo de outra pessoa = 404.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { entrarPelaChamada, linkDaChamada, type ChamadaDb } from "@/lib/estudo/chamada";
import { entrarNoEstudo, falhaEstudo, invalido, mesmaOrigem, semPermissao } from "@/lib/estudo/rota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const db = () => prisma as unknown as ChamadaDb;

export async function POST(req: Request, { params }: { params: { id: string } }) {
  if (!mesmaOrigem(req)) return semPermissao();
  const a = await entrarNoEstudo(req, "chamada-link"); if ("response" in a) return a.response;
  const body = await req.json().catch(() => ({}));
  const r = await linkDaChamada(db(), params.id, a.userId, { trocar: body?.trocar === true });
  return r.ok ? NextResponse.json({ url: r.caminho }, { headers: { "Cache-Control": "no-store" } }) : falhaEstudo(r.reason);
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  if (!mesmaOrigem(req)) return semPermissao();
  const a = await entrarNoEstudo(req, "chamada-entrar"); if ("response" in a) return a.response;
  const body = await req.json().catch(() => ({}));
  if (typeof body?.convite !== "string") return invalido();
  const r = await entrarPelaChamada(db(), params.id, body.convite, a.userId);
  return r.ok ? NextResponse.json({ ok: true, estudoId: r.estudoId, titulo: r.titulo }) : falhaEstudo(r.reason);
}
