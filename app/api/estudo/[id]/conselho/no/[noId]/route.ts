import { NextResponse } from "next/server";
import { entrarNoEstudo, invalido, naoExiste } from "@/lib/estudo/rota";
import { conselhoOn } from "@/lib/conselho/flag";
import { lerNo, prismaConselho } from "@/lib/conselho/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ID = /^[a-f0-9]{24}$/i;

/** GET /api/estudo/[id]/conselho/no/[noId]?pular=0 — um nó com as falas INTEIRAS, paginadas (o fio corta em 1200). */
export async function GET(req: Request, { params }: { params: { id: string; noId: string } }) {
  if (!conselhoOn()) return naoExiste();
  const a = await entrarNoEstudo(req, "conselho-no"); if ("response" in a) return a.response;
  if (!ID.test(params.noId)) return invalido();
  const pular = Number(new URL(req.url).searchParams.get("pular") ?? 0);
  const r = await lerNo(await prismaConselho(), params.id, a.userId, params.noId, { pular: Number.isFinite(pular) ? pular : 0 });
  return r ? NextResponse.json(r) : naoExiste();
}
