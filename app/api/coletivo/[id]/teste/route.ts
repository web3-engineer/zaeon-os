/** POST /api/coletivo/[id]/teste { nodeId } → { teste } — começa (ou retoma) o teste individual do tema (a trava) */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { entrarNoColetivo, falhaColetivo } from "@/lib/coletivo/rota";
import { comecarTesteIndividual } from "@/lib/coletivo/server";
import { dbColetivo, depsReais, genReal } from "@/lib/coletivo/reais";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const e = await entrarNoColetivo(req, "teste", "ai-heavy");
  if ("response" in e) return e.response;
  const body = await req.json().catch(() => ({}));
  const r = await comecarTesteIndividual(dbColetivo(), { salaId: params.id, userId: e.userId, nodeId: String(body?.nodeId ?? "") }, depsReais(), genReal);
  return r.ok ? NextResponse.json({ teste: r.teste }) : falhaColetivo(r.reason);
}
