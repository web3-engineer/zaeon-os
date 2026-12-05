/**
 * POST /api/coletivo/[id]/sinal { to, data[] } — repassa a negociação da voz (offer/answer/ICE, em lote) pra caixa de
 * voz de `to` (evento "rtc"). O remetente vem da SESSÃO; os dois têm de participar da sala. O áudio em si vai direto
 * entre os navegadores (WebRTC) — aqui só passa a conversa de "como se conectar".
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { guard } from "@/src/lib/ratelimit";
import { triggerSafe } from "@/lib/collab/realtime";
import { coletivoOn } from "@/lib/coletivo/flag";
import { falhaColetivo } from "@/lib/coletivo/rota";
import { participantesDa, salaDoUsuario } from "@/lib/coletivo/server";
import { dbColetivo } from "@/lib/coletivo/reais";
import { EV_RTC, caixaDeVoz, lerSinal } from "@/lib/coletivo/aoVivo";
import { resolveUserId } from "@/lib/agent/transcript";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  if (!coletivoOn()) return falhaColetivo("not_found");
  const rl = await guard(req, "coletivo-sinal", "lounge-pos");
  if (!rl.ok) return rl.response;
  const userId = await resolveUserId().catch(() => null);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sinal = lerSinal(await req.json().catch(() => null));
  if (!sinal) return falhaColetivo("invalid");
  const sala = await salaDoUsuario(dbColetivo(), params.id, userId);
  if (!sala || !participantesDa(sala).includes(sinal.to) || sinal.to === userId) return falhaColetivo("not_found");
  await triggerSafe(caixaDeVoz(sala.id, sinal.to), EV_RTC, { from: userId, data: sinal.data });
  return NextResponse.json({ ok: true });
}
