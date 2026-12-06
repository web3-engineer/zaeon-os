/**
 * /api/estudos/board/:id/voz — a VOZ ao vivo no board compartilhado.
 *   GET  → { ice } (STUN público + TURN da VPS quando configurado)
 *   POST { on, mic, eco? } → avisa o board (evento "voz" na presença) quem entrou/saiu do áudio e se o microfone está
 *        aberto; `eco` = a resposta de quem já estava pra quem acabou de entrar (sem laço).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { triggerSafe } from "@/lib/collab/realtime";
import { servidoresIce } from "@/lib/lounge3d/ice";
import { boardDoUsuario, canalBoard } from "@/lib/estudos/board-server";
import { entrarNoBoard, falhaBoard } from "@/lib/estudos/rota";
import { EV_VOZ_BOARD } from "@/lib/estudos/falaBoard";

type Ctx = { params: { id: string } };

export async function GET(req: Request, { params }: Ctx) {
  const a = await entrarNoBoard(req, "estudos-board-voz"); if ("response" in a) return a.response;
  if (!(await boardDoUsuario(params.id, a.userId))) return falhaBoard("not_found");
  return NextResponse.json({ ice: servidoresIce(a.userId) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request, { params }: Ctx) {
  const a = await entrarNoBoard(req, "estudos-board-voz"); if ("response" in a) return a.response;
  if (!(await boardDoUsuario(params.id, a.userId))) return falhaBoard("not_found");
  const b = await req.json().catch(() => ({}));
  await triggerSafe(canalBoard(params.id), EV_VOZ_BOARD, { userId: a.userId, on: b?.on === true, mic: b?.mic === true, eco: b?.eco === true });
  return NextResponse.json({ ok: true });
}
