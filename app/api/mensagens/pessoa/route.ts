/**
 * GET  /api/mensagens/pessoa — #963 PR 2: "Estudam com você" da Nova conversa: quem divide um estudo comigo (dono ou
 *      membro do mesmo estudo), com o estudo em comum, para o POST abaixo abrir a conversa. Até 20 pessoas.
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

export const MAX_ESTUDAM_COMIGO = 20;
const MAX_ESTUDOS = 50;
export type EstudaComigo = { userId: string; nome: string; avatar: string | null; estudoId: string; estudo: string };

export async function GET() {
  const off = exigirMensagens(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return json({ error: "Unauthorized" }, 401);
  // os meus estudos: os que criei e os em que entrei (os mais recentes primeiro)
  const [meus, entrei] = await Promise.all([
    prisma.estudo.findMany({ where: { ownerId: u.id }, select: { id: true, titulo: true, ownerId: true }, orderBy: { updatedAt: "desc" }, take: MAX_ESTUDOS }),
    prisma.estudoMembro.findMany({ where: { userId: u.id }, select: { estudoId: true }, orderBy: { createdAt: "desc" }, take: MAX_ESTUDOS }),
  ]);
  const deles = entrei.length ? await prisma.estudo.findMany({ where: { id: { in: entrei.map((m) => m.estudoId) } }, select: { id: true, titulo: true, ownerId: true } }) : [];
  const estudos = [...meus, ...deles];
  if (!estudos.length) return json({ pessoas: [] });
  const membros = await prisma.estudoMembro.findMany({ where: { estudoId: { in: estudos.map((e) => e.id) } }, select: { estudoId: true, userId: true } });
  // a primeira vez que a pessoa aparece vale (estudo mais recente); eu fico fora
  const porPessoa = new Map<string, string>();
  const anotar = (userId: string, estudoId: string) => { if (userId !== u.id && !porPessoa.has(userId)) porPessoa.set(userId, estudoId); };
  for (const e of estudos) {
    anotar(e.ownerId, e.id);
    for (const m of membros) if (m.estudoId === e.id) anotar(m.userId, e.id);
  }
  const ids = [...porPessoa.keys()].slice(0, MAX_ESTUDAM_COMIGO);
  const gente = await pessoas(ids);
  const titulo = new Map(estudos.map((e) => [e.id, e.titulo]));
  const lista: EstudaComigo[] = ids.flatMap((id) => {
    const p = gente.get(id);
    const estudoId = porPessoa.get(id)!;
    return p ? [{ userId: id, nome: p.nome, avatar: p.avatar, estudoId, estudo: titulo.get(estudoId) ?? "" }] : [];
  });
  return json({ pessoas: lista });
}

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
