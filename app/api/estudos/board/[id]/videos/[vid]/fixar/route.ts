/** POST /api/estudos/board/:id/videos/:vid/fixar → { board } — o vídeo vira um card de VÍDEO no tema (dono/editor). */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { exigirForum } from "@/lib/estudos/forum";
import { fixarVideo } from "@/lib/estudos/forum-server";
import { entrarNoBoard, falhaBoard } from "@/lib/estudos/rota";

export async function POST(req: Request, { params }: { params: { id: string; vid: string } }) {
  const off = exigirForum(); if (off) return off;
  const a = await entrarNoBoard(req, "forum-videos-fixar"); if ("response" in a) return a.response;
  const r = await fixarVideo(params.id, a.userId, params.vid);
  return r.ok ? NextResponse.json({ board: r.board }) : falhaBoard(r.reason);
}
