/**
 * GET /api/estudo/[id]/gente — quem está no estudo (o dono + os membros, com nome, foto e papel), para QUALQUER membro:
 * as fotos do cabeçalho da Sala e o chat direto (a lista do Compartilhar, ?membros=1 em /pessoas, continua só do dono).
 * Estranho = 404.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { papelNoEstudo, prismaDb } from "@/lib/estudo/server";
import { entrarNoEstudo, naoExiste } from "@/lib/estudo/rota";
import { montarGente } from "@/lib/estudo/gente";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "gente"); if ("response" in a) return a.response;
  const r = await papelNoEstudo(await prismaDb(), params.id, a.userId);
  if (!r) return naoExiste();
  const membros = await prisma.estudoMembro.findMany({ where: { estudoId: params.id }, select: { userId: true, papel: true } });
  const ids = [...new Set([r.estudo.ownerId, ...membros.map((m) => m.userId)])];
  const usuarios = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, image: true } });
  return NextResponse.json({ gente: montarGente(r.estudo.ownerId, membros, usuarios), eu: a.userId }, { headers: { "Cache-Control": "no-store" } });
}
