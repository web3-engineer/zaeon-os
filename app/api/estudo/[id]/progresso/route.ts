/**
 * POST /api/estudo/[id]/progresso { licaoId, feito } → { ok, feitas } — #926: "Concluí este passo ✓" (ou desmarcar).
 * Grava na CONTA de quem pede (User.progressoEstudos); qualquer papel no estudo pode (o leitor também estuda).
 * Lição que não está na árvore = 400; sem papel = 404 (nunca revela que o estudo existe); outra origem = 403 (CSRF).
 */
import { NextResponse } from "next/server";
import { prismaDb, type EstudoDb } from "@/lib/estudo/server";
import { entrarNoEstudo, falhaEstudo, invalido, mesmaOrigem, semPermissao } from "@/lib/estudo/rota";
import { marcarLicao, type ProgressoDb } from "@/lib/estudo/progressoAlunoServer";
import { licaoIdValido } from "@/lib/estudo/progressoAluno";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "progresso"); if ("response" in a) return a.response;
  if (!mesmaOrigem(req)) return semPermissao();
  const body = await req.json().catch(() => ({}));
  if (!licaoIdValido(body?.licaoId) || typeof body?.feito !== "boolean") return invalido();
  const r = await marcarLicao((await prismaDb()) as EstudoDb & ProgressoDb, params.id, a.userId, body.licaoId, body.feito);
  return r.ok ? NextResponse.json({ ok: true, feitas: r.feitas }) : falhaEstudo(r.motivo);
}
