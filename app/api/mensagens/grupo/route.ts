/**
 * POST /api/mensagens/grupo { titulo, membros: userId[] } — o "Criar grupo" da Nova conversa (#963 PR 2).
 * Um grupo é um canal com membros (o mesmo do Escritório: aparece lá também), sem agentes — quem quiser chama um depois.
 * Só entram os MEUS CONTATOS (quem tem conversa privada comigo): ninguém é posto num grupo por um estranho; quem não é
 * contato ainda recebe o convite de sempre. Devolve o item da lista, pronto para a `Conversa`. Flag MENSAGENS.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, isObjectId } from "@/lib/canal/server";
import { exigirMensagens } from "@/lib/mensagens/flags";
import { mesmaOrigem } from "@/lib/estudo/rota";
import type { ItemLista } from "@/lib/mensagens/lista";

export const MAX_MEMBROS_GRUPO = 30;
const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const off = exigirMensagens(); if (off) return off;
  if (!mesmaOrigem(req)) return json({ error: "Forbidden" }, 403);
  const u = await sessaoUsuario();
  if (!u) return json({ error: "Unauthorized" }, 401);
  const b = (await req.json().catch(() => ({}))) as { titulo?: unknown; membros?: unknown };
  const titulo = String(b?.titulo ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!titulo) return json({ error: "Dê um nome ao grupo." }, 400);
  const pedidos = [...new Set((Array.isArray(b?.membros) ? b.membros : []).filter(isObjectId))].filter((id) => id !== u.id);
  if (!pedidos.length) return json({ error: "Escolha pelo menos uma pessoa." }, 400);
  if (pedidos.length > MAX_MEMBROS_GRUPO) return json({ error: `No máximo ${MAX_MEMBROS_GRUPO} pessoas.` }, 400);

  // contatos = o outro lado de uma conversa privada comigo
  const dms = await prisma.canal.findMany({
    where: { OR: [{ ownerId: u.id, dmCom: { in: pedidos } }, { ownerId: { in: pedidos }, dmCom: u.id }] },
    select: { ownerId: true, dmCom: true },
  });
  const contatos = new Set(dms.map((c) => (c.ownerId === u.id ? c.dmCom : c.ownerId)).filter((x): x is string => !!x));
  const membros = pedidos.filter((id) => contatos.has(id));
  if (membros.length !== pedidos.length) return json({ error: "Só dá para pôr no grupo quem já é seu contato." }, 400);

  const canal = await prisma.canal.create({ data: { ownerId: u.id, titulo, acesso: "turma", membros, agentes: [] } });
  const item: ItemLista = { id: canal.id, tipo: "grupo", chave: canal.id, titulo, avatar: null, ultima: null, naoLidas: 0 };
  return json({ item }, 201);
}
