/**
 * /api/estudos/board/:id/fala — a CONVERSA do board compartilhado (quem tem papel no board, até leitor, fala).
 *   GET  → { falas } as últimas 50 (pra quem chega ver o que já foi dito)
 *   POST { texto } → grava e avisa todo mundo no board (evento "fala" na presença): vira balão no cursor e no rosto.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { triggerSafe } from "@/lib/collab/realtime";
import { boardDoUsuario, canalBoard } from "@/lib/estudos/board-server";
import { entrarNoBoard, falhaBoard } from "@/lib/estudos/rota";
import { EV_FALA, N_HISTORICO, textoDaFala, type FalaWire } from "@/lib/estudos/falaBoard";

type Ctx = { params: { id: string } };

export async function GET(req: Request, { params }: Ctx) {
  const a = await entrarNoBoard(req, "estudos-board-fala-ler"); if ("response" in a) return a.response;
  if (!(await boardDoUsuario(params.id, a.userId))) return falhaBoard("not_found");
  const rows = await prisma.boardMensagem.findMany({ where: { boardId: params.id }, orderBy: { createdAt: "desc" }, take: N_HISTORICO });
  const ids = [...new Set(rows.map((r) => r.autorId))];
  const gente = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
  const nome = new Map(gente.map((g) => [g.id, g.name || "Alguém"]));
  const falas: FalaWire[] = rows.reverse().map((r) => ({ id: r.id, userId: r.autorId, nome: nome.get(r.autorId) ?? "Alguém", texto: r.texto, em: r.createdAt.toISOString() }));
  return NextResponse.json({ falas }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request, { params }: Ctx) {
  const a = await entrarNoBoard(req, "estudos-board-fala"); if ("response" in a) return a.response;
  const texto = textoDaFala((await req.json().catch(() => ({})))?.texto);
  if (!texto) return falhaBoard("invalid");
  if (!(await boardDoUsuario(params.id, a.userId))) return falhaBoard("not_found");
  const row = await prisma.boardMensagem.create({ data: { boardId: params.id, autorId: a.userId, texto } });
  // gravou: daqui pra frente nada derruba a rota (o nome é só enfeite; sem ele, "Alguém" — e o aviso ao vivo sai igual)
  const u = await prisma.user.findUnique({ where: { id: a.userId }, select: { name: true } }).catch(() => null);
  const fala: FalaWire = { id: row.id, userId: a.userId, nome: u?.name || "Alguém", texto, em: row.createdAt.toISOString() };
  await triggerSafe(canalBoard(params.id), EV_FALA, fala);
  return NextResponse.json({ ok: true, fala }, { status: 201 });
}
