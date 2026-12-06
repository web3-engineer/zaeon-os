/**
 * Fórum de estudos — o MODAL DE VÍDEO de um card (lib/estudos/forum-server). Flag FORUM_ESTUDOS.
 * GET  ?cardId=… → { videos }  (o histórico DESTA pessoa naquele card, o mais novo em cima)
 * POST { cardId, motivo? } → { video }  ("pedir um vídeo"; com `motivo` — mesmo vazio — é "pedir outro": o anterior
 *   vira recusado e o motivo guia a busca). 404 sem_video quando não há vídeo novo; 503 sem busca configurada.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { exigirForum } from "@/lib/estudos/forum";
import { pedirVideo, videosDoCard } from "@/lib/estudos/forum-server";
import { entrarNoBoard, falhaBoard } from "@/lib/estudos/rota";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const off = exigirForum(); if (off) return off;
  const a = await entrarNoBoard(req, "forum-videos-get"); if ("response" in a) return a.response;
  const cardId = new URL(req.url).searchParams.get("cardId"); if (!cardId) return falhaBoard("invalid");
  const r = await videosDoCard(params.id, a.userId, cardId);
  return r.ok ? NextResponse.json({ videos: r.videos }) : falhaBoard(r.reason);
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const off = exigirForum(); if (off) return off;
  const a = await entrarNoBoard(req, "forum-videos-post", "ai-heavy"); if ("response" in a) return a.response;
  const b = await req.json().catch(() => ({})) as { cardId?: unknown; motivo?: unknown };
  const r = await pedirVideo(params.id, a.userId, { cardId: b.cardId, ...("motivo" in b ? { motivo: b.motivo } : {}) });
  if (r.ok) return NextResponse.json({ video: r.video }, { status: 201 });
  if (r.reason === "sem_video") return NextResponse.json({ error: "Não achei outro vídeo agora. Tente com outras palavras.", motivo: "sem_video" }, { status: 404 });
  if (r.reason === "sem_busca") return NextResponse.json({ error: "A busca de vídeos não está disponível agora." }, { status: 503 });
  if (r.reason === "limite") return NextResponse.json({ error: "Você já pediu muitos vídeos neste card." }, { status: 429 });
  return falhaBoard(r.reason);
}
