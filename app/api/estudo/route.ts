import { NextResponse } from "next/server";
import { ErroArvore } from "@/lib/estudo/arvore";
import { criarEstudo, listarEstudos, prismaDb } from "@/lib/estudo/server";
import { entrarNoEstudo, invalido } from "@/lib/estudo/rota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const a = await entrarNoEstudo(req, "lista"); if ("response" in a) return a.response;
  const estudos = await listarEstudos(await prismaDb(), a.userId);
  return NextResponse.json({ estudos });
}

export async function POST(req: Request) {
  const a = await entrarNoEstudo(req, "criar"); if ("response" in a) return a.response;
  const body = await req.json().catch(() => ({}));
  const titulo = typeof body?.titulo === "string" ? body.titulo : "";
  try {
    const e = await criarEstudo(await prismaDb(), { ownerId: a.userId, titulo, arvore: body?.arvore ?? [] });
    return NextResponse.json({ ok: true, id: e.id, rev: e.rev });
  } catch (err) {
    if (err instanceof ErroArvore) return invalido();
    throw err;
  }
}
