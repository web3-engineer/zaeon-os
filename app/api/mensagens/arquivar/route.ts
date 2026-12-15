/**
 * POST /api/mensagens/arquivar { canalId, arquivada } — #978 PR 2 (item 10): arquivar (ou desarquivar) uma conversa.
 * Arquivada: sai da lista (fica em "Arquivadas") e volta sozinha se chegar mensagem nova. Arquivar também desafixa
 * (como no WhatsApp). Vale só para quem arquivou (CanalLeitura). Nada é apagado.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, isObjectId } from "@/lib/canal/server";
import { podeLer } from "@/lib/canal/gate";
import { exigirMensagens } from "@/lib/mensagens/flags";
import { mesmaOrigem } from "@/lib/estudo/rota";

const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const off = exigirMensagens(); if (off) return off;
  if (!mesmaOrigem(req)) return json({ error: "Forbidden" }, 403);
  const u = await sessaoUsuario();
  if (!u) return json({ error: "Unauthorized" }, 401);
  const b = (await req.json().catch(() => ({}))) as { canalId?: unknown; arquivada?: unknown };
  const canalId = String(b?.canalId ?? "");
  if (!isObjectId(canalId) || typeof b?.arquivada !== "boolean") return json({ error: "Inválido" }, 400);
  const canal = await prisma.canal.findUnique({ where: { id: canalId } });
  if (!canal || !podeLer(canal, u.id)) return json({ error: "Not found" }, 404);
  const data = b.arquivada ? { arquivada: true, fixada: false } : { arquivada: false };
  const where = { canalId_userId: { canalId, userId: u.id } };
  try {
    await prisma.canalLeitura.upsert({ where, create: { canalId, userId: u.id, lidoAte: new Date(0), ...data }, update: data });
  } catch {
    await prisma.canalLeitura.update({ where, data });
  }
  return json({ ok: true, arquivada: b.arquivada });
}
