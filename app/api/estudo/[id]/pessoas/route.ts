import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { podeAdministrar } from "@/lib/cartolina/access";
import { criarConviteEstudo, removerMembro } from "@/lib/estudo/convites";
import { papelNoEstudo, prismaDb } from "@/lib/estudo/server";
import { entrarNoEstudo, falhaEstudo, invalido, naoExiste, semPermissao } from "@/lib/estudo/rota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** só o dono mexe em gente; estranho = 404, quem tem outro papel = 403 */
async function soDono(id: string, userId: string): Promise<Response | null> {
  const r = await papelNoEstudo(await prismaDb(), id, userId);
  if (!r) return naoExiste();
  return podeAdministrar(r.papel) ? null : semPermissao();
}

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "pessoas"); if ("response" in a) return a.response;
  const nega = await soDono(params.id, a.userId); if (nega) return nega;
  const url = new URL(req.url);
  // ?membros=1: quem já está no estudo (a lista do "Compartilhar", com o botão de remover)
  if (url.searchParams.get("membros") === "1") {
    const ms = await prisma.estudoMembro.findMany({ where: { estudoId: params.id } });
    const ids = [...new Set(ms.map((x) => x.userId))];
    const nomes = new Map((ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : []).map((u) => [u.id, u.name ?? ""]));
    return NextResponse.json({ membros: ms.map((x) => ({ userId: x.userId, nome: nomes.get(x.userId) ?? "", papel: x.papel })) });
  }
  const q = url.searchParams.get("q")?.trim().slice(0, 80) ?? "";
  if (q.length < 2) return NextResponse.json({ pessoas: [] });
  const pessoas = await prisma.user.findMany({ where: { name: { contains: q, mode: "insensitive" }, id: { not: a.userId } }, select: { id: true, name: true, image: true, course: true }, take: 10 });
  return NextResponse.json({ pessoas });
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "convidar"); if ("response" in a) return a.response;
  const body = await req.json().catch(() => ({}));
  if (typeof body?.userId !== "string" || typeof body?.papel !== "string") return invalido();
  const nega = await soDono(params.id, a.userId); if (nega) return nega;
  const r = await criarConviteEstudo(params.id, a.userId, body.userId, body.papel);
  return r.ok ? NextResponse.json({ ok: true }) : falhaEstudo(r.reason);
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "remover-membro"); if ("response" in a) return a.response;
  const userId = new URL(req.url).searchParams.get("userId") ?? "";
  if (!userId) return invalido();
  const nega = await soDono(params.id, a.userId); if (nega) return nega;
  const r = await removerMembro(params.id, a.userId, userId);
  return r.ok ? NextResponse.json({ ok: true }) : falhaEstudo(r.reason);
}
