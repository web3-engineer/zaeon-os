/**
 * POST /api/mensagens/apagar { canalId } — #978 PR 2 (item 10): "apagar conversa" SÓ PARA MIM.
 * Guarda `apagadaAte = agora` no meu cursor (CanalLeitura): a conversa some da minha lista e o histórico fica limpo para
 * mim; a outra pessoa continua com tudo. Chegou mensagem depois → a conversa volta, só com o que veio depois.
 * Nada sai do banco. (O DELETE /api/canal/[id] apaga para TODO MUNDO e só o dono pode — não é isto.)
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
  const b = (await req.json().catch(() => ({}))) as { canalId?: unknown; confirmar?: unknown };
  const canalId = String(b?.canalId ?? "");
  if (!isObjectId(canalId)) return json({ error: "Inválido" }, 400);
  const canal = await prisma.canal.findUnique({ where: { id: canalId } });
  if (!canal || !podeLer(canal, u.id)) return json({ error: "Not found" }, 404);
  const agora = new Date();
  const data = { apagadaAte: agora, lidoAte: agora, fixada: false, arquivada: false };
  const where = { canalId_userId: { canalId, userId: u.id } };
  try {
    await prisma.canalLeitura.upsert({ where, create: { canalId, userId: u.id, ...data }, update: data });
  } catch {
    await prisma.canalLeitura.update({ where, data });
  }
  return json({ ok: true, apagadaAte: agora.toISOString() });
}
