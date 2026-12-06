/**
 * POST /api/estudos/board/:id/sinal { to, data[] } — repassa a negociação da voz (offer/answer/ICE, em lote) pra caixa
 * de voz de `to` no board. O remetente vem da SESSÃO; os dois têm de ter papel no board.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { guard } from "@/src/lib/ratelimit";
import { resolveUserId } from "@/lib/agent/transcript";
import { triggerSafe } from "@/lib/collab/realtime";
import { boardDoUsuario } from "@/lib/estudos/board-server";
import { falhaBoard } from "@/lib/estudos/rota";
import { lerSinal } from "@/lib/coletivo/aoVivo";
import { EV_RTC_BOARD, caixaDoBoard } from "@/lib/estudos/falaBoard";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const rl = await guard(req, "estudos-board-sinal", "lounge-pos");
  if (!rl.ok) return rl.response;
  const userId = await resolveUserId().catch(() => null);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sinal = lerSinal(await req.json().catch(() => null));
  if (!sinal || sinal.to === userId) return falhaBoard("invalid");
  const [eu, outro] = await Promise.all([boardDoUsuario(params.id, userId), boardDoUsuario(params.id, sinal.to)]);
  if (!eu || !outro) return falhaBoard("not_found");
  await triggerSafe(caixaDoBoard(params.id, sinal.to), EV_RTC_BOARD, { from: userId, data: sinal.data });
  return NextResponse.json({ ok: true });
}
