/**
 * POST /api/estudo/[id]/pusher-auth — autoriza a presença do estudo (`presence-estudo-<id>`: quem está com o estudo
 * aberto agora, a bolinha verde das fotos da Sala). Só quem tem papel no estudo; `user_info` = só o NOME (a foto em
 * data:image passava do limite do Pusher e a pessoa não aparecia online, #468). Corpo do pusher-js: form ou JSON.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { getPusher } from "@/lib/collab/realtime";
import { papelNoEstudo, prismaDb } from "@/lib/estudo/server";
import { entrarNoEstudo, invalido, naoExiste } from "@/lib/estudo/rota";
import { estudoDoCanal } from "@/lib/estudo/gente";
import { conselhoOn } from "@/lib/conselho/flag";
import { marcarVisto } from "@/lib/conselho/acompanhar/ciclo";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "presenca"); if ("response" in a) return a.response;
  let socketId = "", canal = "";
  if ((req.headers.get("content-type") || "").includes("application/json")) {
    const b = await req.json().catch(() => ({}));
    socketId = String(b?.socket_id ?? ""); canal = String(b?.channel_name ?? "");
  } else {
    const p = new URLSearchParams(await req.text().catch(() => ""));
    socketId = p.get("socket_id") ?? ""; canal = p.get("channel_name") ?? "";
  }
  if (!/^[\d.]+$/.test(socketId) || estudoDoCanal(canal) !== params.id) return invalido();
  if (!(await papelNoEstudo(await prismaDb(), params.id, a.userId))) return naoExiste();
  // Conselho (C6): "abriu a sala" — no máximo 1 gravação por hora; flag desligada = não toca no banco
  if (conselhoOn()) void marcarVisto(prisma as never, params.id, a.userId, Date.now()).catch(() => undefined);
  const pusher = getPusher();
  if (!pusher) return NextResponse.json({ error: "realtime desligado" }, { status: 503 });
  const u = await prisma.user.findUnique({ where: { id: a.userId }, select: { name: true } }).catch(() => null);
  return NextResponse.json(pusher.authorizeChannel(socketId, canal, { user_id: a.userId, user_info: { nome: (u?.name || "Alguém").slice(0, 80) } }));
}
