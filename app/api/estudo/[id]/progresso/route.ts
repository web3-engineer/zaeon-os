/**
 * POST /api/estudo/[id]/progresso { licaoId, feito } → { ok, feitas } — #926: "Concluí este passo ✓" (ou desmarcar).
 * Grava na CONTA de quem pede (User.progressoEstudos); qualquer papel no estudo pode (o leitor também estuda).
 * Lição que não está na árvore = 400; sem papel = 404 (nunca revela que o estudo existe).
 */
import { NextResponse } from "next/server";
import { prismaDb, type EstudoDb } from "@/lib/estudo/server";
import { entrarNoEstudo, falhaEstudo, invalido } from "@/lib/estudo/rota";
import { marcarLicao, type ProgressoDb } from "@/lib/estudo/progressoAlunoServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO = /^[\w-]{1,64}$/;

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "progresso"); if ("response" in a) return a.response;
  const body = await req.json().catch(() => ({}));
  if (typeof body?.licaoId !== "string" || !NO.test(body.licaoId) || typeof body?.feito !== "boolean") return invalido();
  const r = await marcarLicao((await prismaDb()) as EstudoDb & ProgressoDb, params.id, a.userId, body.licaoId, body.feito);
  return r.ok ? NextResponse.json({ ok: true, feitas: r.feitas }) : falhaEstudo(r.motivo);
}
