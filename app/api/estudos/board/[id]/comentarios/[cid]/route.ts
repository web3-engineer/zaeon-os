/** DELETE /api/estudos/board/:id/comentarios/:cid — apaga (quem escreveu ou o dono do board). Flag FORUM_ESTUDOS. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { exigirForum } from "@/lib/estudos/forum";
import { apagarComentario } from "@/lib/estudos/forum-server";
import { entrarNoBoard, falhaBoard } from "@/lib/estudos/rota";

export async function DELETE(req: Request, { params }: { params: { id: string; cid: string } }) {
  const off = exigirForum(); if (off) return off;
  const a = await entrarNoBoard(req, "forum-coment-del"); if ("response" in a) return a.response;
  const r = await apagarComentario(params.id, a.userId, params.cid);
  return r.ok ? NextResponse.json({ ok: true }) : falhaBoard(r.reason);
}
