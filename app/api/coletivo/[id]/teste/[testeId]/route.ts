/**
 * POST /api/coletivo/[id]/teste/[testeId] { resposta } → { teste, nota, comentario, fim? } — corrige a resposta da vez
 * (no servidor, rubrica 0–2). Aprovou o tema → os próximos destravam e, se outra pessoa da sala também passou, o
 * Examiner abre o teste coletivo no canal da turma.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { entrarNoColetivo, falhaColetivo } from "@/lib/coletivo/rota";
import { responderTesteIndividual } from "@/lib/coletivo/server";
import { dbColetivo, depsReais, efeitosReais, genReal } from "@/lib/coletivo/reais";

export async function POST(req: Request, { params }: { params: { id: string; testeId: string } }) {
  const e = await entrarNoColetivo(req, "resposta", "ai-heavy");
  if ("response" in e) return e.response;
  const body = await req.json().catch(() => ({}));
  const r = await responderTesteIndividual(dbColetivo(), { salaId: params.id, userId: e.userId, testeId: params.testeId, resposta: String(body?.resposta ?? "") }, depsReais(), genReal, efeitosReais());
  if (!r.ok) return falhaColetivo(r.reason);
  const { ok: _ok, ...resto } = r;
  return NextResponse.json(resto);
}
