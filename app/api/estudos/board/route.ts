/**
 * GET /api/estudos/board → { board, compartilhados } — o MEU board de Meus Estudos (criado na 1ª vez) e os boards em
 * que sou convidado. lib/estudos/board-server.
 * GET /api/estudos/board?lista=1 → { meu, compartilhados } — #934: só id e título, pra sidebar (não cria o meu board).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { boardsCompartilhados, listaDeBoards, meuBoard } from "@/lib/estudos/board-server";
import { entrarNoBoard } from "@/lib/estudos/rota";
import { forumOn } from "@/lib/estudos/forum";

export async function GET(req: Request) {
  // #934: `?lista=1` = só os nomes, pra sidebar ("Em grupo") — leve e sem criar o meu board
  if (new URL(req.url).searchParams.get("lista") === "1") {
    const l = await entrarNoBoard(req, "estudos-board-lista"); if ("response" in l) return l.response;
    return NextResponse.json(await listaDeBoards(l.userId));
  }
  const a = await entrarNoBoard(req, "estudos-board-get"); if ("response" in a) return a.response;
  const [board, compartilhados] = await Promise.all([meuBoard(a.userId), boardsCompartilhados(a.userId)]);
  // `forum`: o board compartilhado abre como FÓRUM (FORUM_ESTUDOS — lib/estudos/forum)
  return NextResponse.json({ board, compartilhados, forum: forumOn() });
}
