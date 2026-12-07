/**
 * /api/estudo/[id]/publicar — o dono publica o estudo revisado como curso (cópia congelada) ou retira da vitrine.
 *   POST { titulo, resumo, precoUsd } → 201 { slug, versao } · 409 { code } (academico/pendentes/sem_licoes/mudou)
 *     · 409 { code: "arquivo", nome } (o binário do Studio sumiu) · 500 { code: "falha_copia" } (erro inesperado da cópia)
 *   DELETE → 200 (o curso vira `retirado`; quem comprou continua lendo)
 */
import { NextResponse } from "next/server";
import { prismaDb } from "@/lib/estudo/server";
import { publicarCurso, retirarCurso, slugDoCurso, type PublicarDb } from "@/lib/estudo/publicarCurso";
import { entrarNoEstudoCurso, falhaEstudo, invalido } from "@/lib/estudo/rota";
import { readStudioFile, writeStudioFile } from "@/lib/studio/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120; // copia os binários do Studio (imagens, HTML, narrações) um a um

const CONFLITO = new Set(["academico", "pendentes", "sem_licoes", "mudou"]);

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudoCurso(req, "publicar"); if ("response" in a) return a.response;
  const body = await req.json().catch(() => null);
  if (!body || typeof body.titulo !== "string" || typeof body.resumo !== "string" || typeof body.precoUsd !== "number") return invalido();
  const db = (await prismaDb()) as unknown as PublicarDb;
  let r: Awaited<ReturnType<typeof publicarCurso>>;
  try {
    r = await publicarCurso(db, params.id, a.userId, { titulo: body.titulo, resumo: body.resumo, precoUsd: body.precoUsd }, {
      ler: readStudioFile, gravar: writeStudioFile, slug: slugDoCurso,
    });
  } catch (err) {
    // a tentativa já desfez as próprias linhas; a sala pede pra tentar de novo
    console.error("[estudo/publicar] cópia falhou", params.id, err);
    return NextResponse.json({ code: "falha_copia" }, { status: 500 });
  }
  if (r.ok) return NextResponse.json({ slug: r.slug, versao: r.versao }, { status: 201 });
  if (r.motivo === "arquivo") return NextResponse.json({ code: "arquivo", nome: r.nome }, { status: 409 });
  if (CONFLITO.has(r.motivo)) return NextResponse.json({ code: r.motivo }, { status: 409 });
  return falhaEstudo(r.motivo);
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudoCurso(req, "publicar"); if ("response" in a) return a.response;
  const r = await retirarCurso((await prismaDb()) as unknown as PublicarDb, params.id, a.userId);
  if (!r.ok) return falhaEstudo(r.motivo);
  return NextResponse.json({ ok: true });
}
