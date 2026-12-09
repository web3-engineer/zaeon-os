/**
 * POST /api/mensagens/pessoa { userId, estudoId } — abre (ou reabre) a conversa privada com quem divide um ESTUDO comigo,
 * sem convite: é o clique na foto da pessoa na Sala de Estudo. Fora de um estudo em comum, nada muda (continua o convite).
 * Devolve o item da lista das Mensagens, pronto para a `Conversa`. Flag MENSAGENS (404 desligada).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, pessoas, isObjectId } from "@/lib/canal/server";
import { exigirMensagens } from "@/lib/mensagens/flags";
import { abrirDmComPessoa, type DmDb } from "@/lib/mensagens/dmPessoa";
import { tituloConversa } from "@/lib/canal/convite";
import { papelNoEstudo, prismaDb } from "@/lib/estudo/server";
import { mesmaOrigem } from "@/lib/estudo/rota";
import type { ItemLista } from "@/lib/mensagens/lista";

const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const off = exigirMensagens(); if (off) return off;
  if (!mesmaOrigem(req)) return json({ error: "Forbidden" }, 403);
  const u = await sessaoUsuario();
  if (!u) return json({ error: "Unauthorized" }, 401);
  const b = (await req.json().catch(() => ({}))) as { userId?: unknown; estudoId?: unknown };
  const outro = String(b?.userId ?? ""), estudoId = String(b?.estudoId ?? "");
  if (!isObjectId(outro) || !isObjectId(estudoId) || outro === u.id) return json({ error: "Inválido" }, 400);

  // as DUAS pessoas têm papel no mesmo estudo (senão: 404, como para quem não vê o estudo)
  const db = await prismaDb();
  const [eu, ela] = await Promise.all([papelNoEstudo(db, estudoId, u.id), papelNoEstudo(db, estudoId, outro)]);
  if (!eu || !ela) return json({ error: "Not found" }, 404);

  const p = (await pessoas([outro])).get(outro);
  const canalId = await abrirDmComPessoa(prisma as unknown as DmDb, u.id, outro, tituloConversa(u.name, p?.nome));
  const item: ItemLista = { id: canalId, tipo: "pessoa", chave: outro, titulo: p?.nome ?? "Alguém", avatar: p?.avatar ?? null, ultima: null, naoLidas: 0 };
  return json({ item });
}
