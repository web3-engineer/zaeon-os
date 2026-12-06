/**
 * Fórum de estudos — os COMENTÁRIOS de um card (lib/estudos/forum-server). Flag FORUM_ESTUDOS.
 * GET  ?cardId=…   → { comentarios }   (qualquer papel)
 * GET  ?contagem=1 → { contagem }       (o 💬 N de cada card)
 * POST { cardId, texto, parentId? } → { id }   (qualquer papel; avisa o board com o evento `comentario`)
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { exigirForum } from "@/lib/estudos/forum";
import { comentarNoCard, comentariosDoCard, contagemDeComentarios } from "@/lib/estudos/forum-server";
import { entrarNoBoard, falhaBoard } from "@/lib/estudos/rota";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const off = exigirForum(); if (off) return off;
  const a = await entrarNoBoard(req, "forum-coment-get"); if ("response" in a) return a.response;
  const q = new URL(req.url).searchParams;
  if (q.get("contagem")) {
    const r = await contagemDeComentarios(params.id, a.userId);
    return r.ok ? NextResponse.json({ contagem: r.contagem }) : falhaBoard(r.reason);
  }
  const cardId = q.get("cardId"); if (!cardId) return falhaBoard("invalid");
  const r = await comentariosDoCard(params.id, a.userId, cardId);
  return r.ok ? NextResponse.json({ comentarios: r.comentarios }) : falhaBoard(r.reason);
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const off = exigirForum(); if (off) return off;
  const a = await entrarNoBoard(req, "forum-coment-post"); if ("response" in a) return a.response;
  const b = await req.json().catch(() => ({})) as { cardId?: unknown; texto?: unknown; parentId?: unknown };
  const r = await comentarNoCard(params.id, a.userId, { cardId: b.cardId, texto: b.texto, parentId: b.parentId });
  return r.ok ? NextResponse.json({ id: r.id }, { status: 201 }) : falhaBoard(r.reason);
}
