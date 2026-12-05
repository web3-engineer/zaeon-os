/** POST /api/coletivo/[id]/convite → { url } — o link de convite da turma (só o dono; vale 7 dias) */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { entrarNoColetivo, falhaColetivo } from "@/lib/coletivo/rota";
import { gerarLinkConvite } from "@/lib/coletivo/server";
import { dbColetivo } from "@/lib/coletivo/reais";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const e = await entrarNoColetivo(req, "gerir");
  if ("response" in e) return e.response;
  const url = await gerarLinkConvite(dbColetivo(), params.id, e.userId);
  return url ? NextResponse.json({ url }) : falhaColetivo("not_found");
}
