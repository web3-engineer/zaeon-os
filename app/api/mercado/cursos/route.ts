/**
 * /api/mercado/cursos — o curso a partir do estudo com selo.
 *   GET ?pesquisa=<slug> → { podeCriar, curso: { slug, status } | null }  (anônimo: nada a fazer)
 *   POST { pesquisa } → 201 { slug } — o agente monta o rascunho (ou devolve o que já existe).
 *        404 não existe · 403 não é o autor / sem selo · 503 o agente não conseguiu.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { guard } from "@/src/lib/ratelimit";
import { studioUid } from "@/lib/studio/auth";
import { exigirMercado } from "@/lib/mercado/flags";
import { genReal } from "@/lib/publicacao/exame";
import { indisponivel } from "@/lib/mercado/resposta";
import { criarRascunho, estadoParaPesquisa, type DbCursoAutor } from "@/lib/mercado/cursoAutorServer";

const SLUG = /^[a-z0-9-]{1,80}$/;
const db = () => prisma as unknown as DbCursoAutor;

export async function GET(req: Request) {
  const off = exigirMercado(); if (off) return off;
  const pesquisa = new URL(req.url).searchParams.get("pesquisa") ?? "";
  if (!SLUG.test(pesquisa)) return NextResponse.json({ error: "pesquisa inválida" }, { status: 400 });
  const uid = await studioUid();
  if (!uid) return NextResponse.json({ podeCriar: false, curso: null });
  try {
    return NextResponse.json(await estadoParaPesquisa(db(), uid, pesquisa), { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return indisponivel("curso do estudo", e); }
}

const ERROS = {
  nao_existe: ["Estudo não encontrado.", 404],
  nao_e_autor: ["Só o autor do estudo pode transformá-lo em curso.", 403],
  sem_selo: ["Só um estudo publicado com selo de autor verificado vira curso.", 403],
  llm: ["O agente não conseguiu montar o rascunho agora. Tente de novo em instantes.", 503],
} as const;

export async function POST(req: Request) {
  const off = exigirMercado(); if (off) return off;
  const uid = await studioUid();
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rl = await guard(req, "mercado-curso-criar", "ai-heavy");
  if (!rl.ok) return rl.response;
  const b = (await req.json().catch(() => ({}))) as { pesquisa?: unknown };
  const pesquisa = typeof b.pesquisa === "string" && SLUG.test(b.pesquisa) ? b.pesquisa : null;
  if (!pesquisa) return NextResponse.json({ error: "pesquisa inválida" }, { status: 400 });
  let r: Awaited<ReturnType<typeof criarRascunho>>;
  try { r = await criarRascunho(db(), uid, pesquisa, { gen: genReal }); } catch (e) { return indisponivel("criar curso", e); }
  if (r.ok) return NextResponse.json({ slug: r.slug }, { status: 201 });
  const [error, status] = ERROS[r.code];
  return NextResponse.json({ error, code: r.code }, { status });
}
