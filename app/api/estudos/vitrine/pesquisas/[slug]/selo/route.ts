/**
 * GET /api/estudos/vitrine/pesquisas/[slug]/selo — a PROVA PÚBLICA do selo "✓ Autor verificado" (P4, lib/publicacao/selo).
 * Público (sem sessão). 404 se não existe, não está publicada ou não tem selo. Nunca devolve o conteúdo do exame.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { carregarSelo } from "@/lib/publicacao/selo";
import { modulosDaTrilha } from "@/lib/publicacao/server";

export async function GET(_req: Request, { params }: { params: { slug: string } }) {
  if (!/^[a-z0-9-]{1,80}$/.test(params.slug ?? "")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const r = await carregarSelo(prisma as never, params.slug, (c) => (modulosDaTrilha(c) ?? []).map((m) => m.id)).catch(() => null);
  if (!r) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(r, { headers: { "Cache-Control": "public, max-age=60" } });
}
