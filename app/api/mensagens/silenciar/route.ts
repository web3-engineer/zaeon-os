/**
 * POST /api/mensagens/silenciar { canalId, silenciada } — silenciar (ou reativar) uma conversa (#963 PR 2, item 11).
 * Silenciada: as mensagens dela não entram no selo de não lidas da sidebar; na lista ela continua, com um sino cortado.
 * Vale só pra quem silenciou (fica no cursor de leitura dela, CanalLeitura). Só quem lê a conversa. Flag MENSAGENS.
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
  const b = (await req.json().catch(() => ({}))) as { canalId?: unknown; silenciada?: unknown };
  const canalId = String(b?.canalId ?? "");
  if (!isObjectId(canalId) || typeof b?.silenciada !== "boolean") return json({ error: "Inválido" }, 400);
  const canal = await prisma.canal.findUnique({ where: { id: canalId } });
  if (!canal || !podeLer(canal, u.id)) return json({ error: "Not found" }, 404);
  // sem cursor ainda: nasce no começo dos tempos (= "sem cursor": o que não foi lido continua não lido; silenciar não
  // marca nada como lido). Duas gravações ao mesmo tempo (o "lida" da conversa que acabou de abrir) podem bater na chave
  // única (canalId, userId): a que perdeu vira um update.
  const where = { canalId_userId: { canalId, userId: u.id } };
  try {
    await prisma.canalLeitura.upsert({ where, create: { canalId, userId: u.id, lidoAte: new Date(0), silenciada: b.silenciada }, update: { silenciada: b.silenciada } });
  } catch {
    await prisma.canalLeitura.update({ where, data: { silenciada: b.silenciada } });
  }
  return json({ ok: true, silenciada: b.silenciada });
}
