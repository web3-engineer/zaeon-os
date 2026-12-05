/**
 * /api/onboard/vistos — #629: os tutoriais/dicas do laboratório que a pessoa JÁ VIU, na conta (User.toursVistos).
 *   GET    → { vistos: string[], popups: string[] }
 *   POST   { itens?: string[], popups?: string[] }
 *            itens: junta aos já vistos (só itens conhecidos: lib/onboarding/vistosConta)
 *            popups (#917): TROCA a lista de pop-ups de notificação já mostrados (o cliente manda só os pendentes)
 *          → { vistos, popups }
 *   DELETE → esquece os tutoriais ("Rever tutorial") → { vistos: [] } (os pop-ups ficam: senão voltavam a abrir)
 * Só a própria conta (sessão). Não mexe no `tourDone` (missão do tablet / boas-vindas).
 * #917: os pop-ups moram no mesmo campo, como "popup:<chave>" — sem campo novo. Cada escrita guarda as duas partes.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/lib/auth";
import { prisma } from "@/src/lib/prisma";
import { juntarVistos, limparItens, limparPopups, popupsDoBanco } from "@/lib/onboarding/vistosConta";

async function email(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user?.email ?? null;
}
const semLogin = () => NextResponse.json({ error: "Unauthorized" }, { status: 401 });

export async function GET() {
  const e = await email(); if (!e) return semLogin();
  const u = await prisma.user.findUnique({ where: { email: e }, select: { toursVistos: true } });
  return NextResponse.json({ vistos: limparItens(u?.toursVistos), popups: popupsDoBanco(u?.toursVistos) });
}

export async function POST(req: Request) {
  const e = await email(); if (!e) return semLogin();
  const body = (await req.json().catch(() => null)) as { itens?: unknown; popups?: unknown } | null;
  const novos = limparItens(body?.itens);
  const trocaPopups = Array.isArray(body?.popups);
  if (!novos.length && !trocaPopups) return NextResponse.json({ error: "itens inválidos" }, { status: 400 });
  try {
    const u = await prisma.user.findUnique({ where: { email: e }, select: { toursVistos: true } });
    const vistos = limparItens([...limparItens(u?.toursVistos), ...novos]);
    const popups = trocaPopups ? limparPopups(body!.popups) : popupsDoBanco(u?.toursVistos);
    await prisma.user.update({ where: { email: e }, data: { toursVistos: juntarVistos(vistos, popups) } });
    return NextResponse.json({ vistos, popups });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Erro" }, { status: 500 });
  }
}

export async function DELETE() {
  const e = await email(); if (!e) return semLogin();
  try {
    const u = await prisma.user.findUnique({ where: { email: e }, select: { toursVistos: true } });
    await prisma.user.update({ where: { email: e }, data: { toursVistos: juntarVistos([], popupsDoBanco(u?.toursVistos)) } });
    return NextResponse.json({ vistos: [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Erro" }, { status: 500 });
  }
}
