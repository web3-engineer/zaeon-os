import { NextResponse } from "next/server";
import { apagarEstudo, lerEstudo, prismaDb, salvarArvore } from "@/lib/estudo/server";
import { entrarNoEstudo, falhaEstudo, invalido, naoExiste } from "@/lib/estudo/rota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "ler"); if ("response" in a) return a.response;
  const r = await lerEstudo(await prismaDb(), params.id, a.userId);
  if (!r) return naoExiste();
  return NextResponse.json({ estudo: r.estudo, arquivos: r.arquivos, papel: r.papel });
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "salvar"); if ("response" in a) return a.response;
  const body = await req.json().catch(() => ({}));
  if (!Number.isInteger(body?.rev) || body?.arvore === undefined) return invalido();
  const r = await salvarArvore(await prismaDb(), params.id, a.userId, { arvore: body.arvore, rev: body.rev });
  if (r.ok) return NextResponse.json({ ok: true, rev: r.rev });
  return falhaEstudo(r.motivo, r.motivo === "conflito" ? { atual: r.atual } : undefined);
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "apagar"); if ("response" in a) return a.response;
  const r = await apagarEstudo(await prismaDb(), params.id, a.userId);
  return r.ok ? NextResponse.json({ ok: true }) : falhaEstudo(r.motivo);
}
