/** POST /api/coletivo/[id]/entrar { token } — entra na sala (e no canal da turma) com o link de convite */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { entrarNoColetivo, falhaColetivo } from "@/lib/coletivo/rota";
import { entrarComConvite } from "@/lib/coletivo/server";
import { dbColetivo } from "@/lib/coletivo/reais";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const e = await entrarNoColetivo(req, "entrar");
  if ("response" in e) return e.response;
  const body = await req.json().catch(() => ({}));
  return (await entrarComConvite(dbColetivo(), params.id, e.userId, body?.token)) ? NextResponse.json({ ok: true }) : falhaColetivo("not_found");
}
