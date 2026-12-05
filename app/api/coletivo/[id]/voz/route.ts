/**
 * GET  /api/coletivo/[id]/voz → { ice } — os servidores ICE da voz (STUN público + TURN da VPS quando configurado).
 * POST /api/coletivo/[id]/voz { on, mic, eco? } — avisa a sala (presença, evento "voz") que a pessoa entrou/saiu do
 * áudio e se o microfone está aberto. `eco` = a resposta de quem já estava, pra quem acabou de entrar (sem laço).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { triggerSafe } from "@/lib/collab/realtime";
import { servidoresIce } from "@/lib/lounge3d/ice";
import { entrarNoColetivo, falhaColetivo } from "@/lib/coletivo/rota";
import { salaDoUsuario } from "@/lib/coletivo/server";
import { dbColetivo } from "@/lib/coletivo/reais";
import { EV_VOZ, presencaDaSala } from "@/lib/coletivo/aoVivo";

type Ctx = { params: { id: string } };

export async function GET(req: Request, { params }: Ctx) {
  const e = await entrarNoColetivo(req, "voz");
  if ("response" in e) return e.response;
  if (!(await salaDoUsuario(dbColetivo(), params.id, e.userId))) return falhaColetivo("not_found");
  return NextResponse.json({ ice: servidoresIce(e.userId) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request, { params }: Ctx) {
  const e = await entrarNoColetivo(req, "voz");
  if ("response" in e) return e.response;
  const sala = await salaDoUsuario(dbColetivo(), params.id, e.userId);
  if (!sala) return falhaColetivo("not_found");
  const b = await req.json().catch(() => ({}));
  await triggerSafe(presencaDaSala(sala.id), EV_VOZ, { userId: e.userId, on: b?.on === true, mic: b?.mic === true, eco: b?.eco === true });
  return NextResponse.json({ ok: true });
}
