/**
 * POST /api/coletivo/[id]/pusher-auth — autoriza os canais ao vivo da sala no pusher-js (socket_id, channel_name):
 * a presença (quem está aqui), a CAIXA de voz da própria pessoa e a conversa da turma desta sala. Só participante.
 * Presença leva só o nome no user_info (foto inteira passaria do limite do Pusher — a tela tem as fotos da turma).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { getPusher } from "@/lib/collab/realtime";
import { entrarNoColetivo } from "@/lib/coletivo/rota";
import { salaDoUsuario } from "@/lib/coletivo/server";
import { dbColetivo } from "@/lib/coletivo/reais";
import { lerCanalAoVivo, podeAssinar } from "@/lib/coletivo/aoVivo";

async function lerCorpo(req: Request): Promise<{ socketId: string; channel: string }> {
  if ((req.headers.get("content-type") || "").includes("application/json")) {
    const b = await req.json().catch(() => ({}));
    return { socketId: String(b?.socket_id ?? ""), channel: String(b?.channel_name ?? "") };
  }
  const p = new URLSearchParams(await req.text().catch(() => ""));
  return { socketId: p.get("socket_id") ?? "", channel: p.get("channel_name") ?? "" };
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const e = await entrarNoColetivo(req, "aovivo");
  if ("response" in e) return e.response;
  const { socketId, channel } = await lerCorpo(req);
  if (!/^[\d.]+$/.test(socketId)) return NextResponse.json({ error: "socket_id inválido" }, { status: 400 });
  const c = lerCanalAoVivo(channel);
  if (!c) return NextResponse.json({ error: "canal inválido" }, { status: 400 });
  const sala = await salaDoUsuario(dbColetivo(), params.id, e.userId);
  if (!sala || !podeAssinar(c, { salaId: sala.id, canalId: sala.canalId, userId: e.userId, participa: true })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const pusher = getPusher();
  if (!pusher) return NextResponse.json({ error: "realtime desligado" }, { status: 503 });
  if (c.tipo !== "presenca") return NextResponse.json(pusher.authorizeChannel(socketId, channel));
  const u = await prisma.user.findUnique({ where: { id: e.userId }, select: { name: true } }).catch(() => null);
  return NextResponse.json(pusher.authorizeChannel(socketId, channel, { user_id: e.userId, user_info: { nome: (u?.name || "Alguém").slice(0, 80) } }));
}
