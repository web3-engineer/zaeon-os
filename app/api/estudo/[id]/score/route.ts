import { NextResponse } from "next/server";
import { prismaDb } from "@/lib/estudo/server";
import { entrarNoGerador, naoExiste } from "@/lib/estudo/rota";
import { placar, type TarefasDb } from "@/lib/estudo/tarefas/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/estudo/[id]/score — o placar do estudo do grupo (pontos, tarefas provadas, em andamento) */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoGerador(req, "score"); if ("response" in a) return a.response;
  const r = await placar((await prismaDb()) as unknown as TarefasDb, params.id, a.userId);
  if (!r) return naoExiste();
  return NextResponse.json(r);
}
