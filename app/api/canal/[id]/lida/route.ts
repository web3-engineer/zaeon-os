/**
 * /api/canal/[id]/lida — o cursor de leitura das Mensagens (lib/mensagens/leitura).
 *   POST → marca "li até agora" (só anda pra frente) e, na conversa privada entre duas pessoas (dmCom), avisa o outro
 *          lado (EV_LIDA) pra acender os ✓✓. Grupo e conversa com agente: grava, sem recibo.
 *   GET  → { leituras: [{ userId, lidoAte }] } dos OUTROS — só na conversa privada (nos demais, []).
 * Flag MENSAGENS (404 desligada). Sessão obrigatória; quem não lê o canal recebe 403.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, isObjectId } from "@/lib/canal/server";
import { podeLer } from "@/lib/canal/gate";
import { EV_LIDA, publicarPusher } from "@/lib/canal/realtime";
import { exigirMensagens } from "@/lib/mensagens/flags";

type Ctx = { params: { id: string } };

async function carregar(id: string) {
  const off = exigirMensagens(); if (off) return { erro: off };
  const u = await sessaoUsuario();
  if (!u) return { erro: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (!isObjectId(id)) return { erro: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  const canal = await prisma.canal.findUnique({ where: { id } });
  if (!canal) return { erro: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  if (!podeLer(canal, u.id)) return { erro: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { u, canal };
}

export async function POST(_req: Request, { params }: Ctx) {
  const r = await carregar(params.id); if ("erro" in r) return r.erro;
  const { u, canal } = r;
  const chave = { canalId_userId: { canalId: canal.id, userId: u.id } };
  const antes = await prisma.canalLeitura.findUnique({ where: chave });
  const agora = new Date();
  const lidoAte = antes && antes.lidoAte.getTime() > agora.getTime() ? antes.lidoAte : agora;
  await prisma.canalLeitura.upsert({ where: chave, create: { canalId: canal.id, userId: u.id, lidoAte }, update: { lidoAte } });
  if (canal.dmCom) await publicarPusher(canal.id, EV_LIDA, { userId: u.id, lidoAte: lidoAte.toISOString() });
  return NextResponse.json({ ok: true, lidoAte: lidoAte.toISOString() });
}

export async function GET(_req: Request, { params }: Ctx) {
  const r = await carregar(params.id); if ("erro" in r) return r.erro;
  const { u, canal } = r;
  if (!canal.dmCom) return NextResponse.json({ leituras: [] });
  const linhas = await prisma.canalLeitura.findMany({ where: { canalId: canal.id } });
  return NextResponse.json({ leituras: linhas.filter((l) => l.userId !== u.id).map((l) => ({ userId: l.userId, lidoAte: l.lidoAte.toISOString() })) });
}
