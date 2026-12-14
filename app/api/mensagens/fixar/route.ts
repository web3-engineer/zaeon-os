/**
 * POST /api/mensagens/fixar { canalId, fixada } — fixar (ou desafixar) uma conversa no topo da lista (#968 PR 2, item 12).
 * Vale só pra quem fixou (fica no cursor de leitura dela, CanalLeitura, como o silenciar). No máximo MAX_FIXADAS:
 * a 6ª responde 409 com o texto que a tela mostra. Só quem lê a conversa. Flag MENSAGENS.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, isObjectId } from "@/lib/canal/server";
import { podeLer } from "@/lib/canal/gate";
import { exigirMensagens } from "@/lib/mensagens/flags";
import { mesmaOrigem } from "@/lib/estudo/rota";
import { MAX_FIXADAS, TEXTO_LIMITE_FIXADAS } from "@/lib/mensagens/lista";

const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const off = exigirMensagens(); if (off) return off;
  if (!mesmaOrigem(req)) return json({ error: "Forbidden" }, 403);
  const u = await sessaoUsuario();
  if (!u) return json({ error: "Unauthorized" }, 401);
  const b = (await req.json().catch(() => ({}))) as { canalId?: unknown; fixada?: unknown };
  const canalId = String(b?.canalId ?? "");
  if (!isObjectId(canalId) || typeof b?.fixada !== "boolean") return json({ error: "Inválido" }, 400);
  const canal = await prisma.canal.findUnique({ where: { id: canalId } });
  if (!canal || !podeLer(canal, u.id)) return json({ error: "Not found" }, 404);
  if (b.fixada) {
    const outras = await prisma.canalLeitura.count({ where: { userId: u.id, fixada: true, canalId: { not: canalId } } });
    if (outras >= MAX_FIXADAS) return json({ error: TEXTO_LIMITE_FIXADAS }, 409);
  }
  // sem cursor ainda: nasce no começo dos tempos (fixar não marca nada como lido). A gravação que perder a corrida na
  // chave única (canalId, userId) vira um update — o mesmo jeito do silenciar.
  const where = { canalId_userId: { canalId, userId: u.id } };
  try {
    await prisma.canalLeitura.upsert({ where, create: { canalId, userId: u.id, lidoAte: new Date(0), fixada: b.fixada }, update: { fixada: b.fixada } });
  } catch {
    await prisma.canalLeitura.update({ where, data: { fixada: b.fixada } });
  }
  return json({ ok: true, fixada: b.fixada });
}
