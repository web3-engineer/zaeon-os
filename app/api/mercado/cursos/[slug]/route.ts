/**
 * /api/mercado/cursos/[slug] — o curso do autor.
 *   GET → { curso, souAutor, comprado, aprovados, modulosCrus? } (o estudo e a prova só pra quem comprou ou pro autor;
 *         o gabarito nunca sai) · 404 não existe / rascunho de outra pessoa.
 *   PATCH { titulo?, resumo?, precoUsd?, modulos?, publicar? } → { ok } · 403 não é o autor · 422 inválido { error }.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { guard } from "@/src/lib/ratelimit";
import { studioUid } from "@/lib/studio/auth";
import { exigirMercado } from "@/lib/mercado/flags";
import { indisponivel } from "@/lib/mercado/resposta";
import { cursoParaLeitor, salvarCurso, type DbCursoAutor } from "@/lib/mercado/cursoAutorServer";

const SLUG = /^[a-z0-9-]{1,80}$/;
const db = () => prisma as unknown as DbCursoAutor;

export async function GET(_req: Request, { params }: { params: { slug: string } }) {
  const off = exigirMercado(); if (off) return off;
  if (!SLUG.test(params.slug)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  let r: Awaited<ReturnType<typeof cursoParaLeitor>>;
  try { r = await cursoParaLeitor(db(), await studioUid(), params.slug); } catch (e) { return indisponivel("ler curso", e); }
  if (!r) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(req: Request, { params }: { params: { slug: string } }) {
  const off = exigirMercado(); if (off) return off;
  const uid = await studioUid();
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!SLUG.test(params.slug)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const rl = await guard(req, "mercado-curso-salvar", "ai-light");
  if (!rl.ok) return rl.response;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  let r: Awaited<ReturnType<typeof salvarCurso>>;
  try { r = await salvarCurso(db(), uid, params.slug, b); } catch (e) { return indisponivel("salvar curso", e); }
  if (r.ok) return NextResponse.json({ ok: true });
  if (r.code === "nao_existe") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (r.code === "nao_e_autor") return NextResponse.json({ error: "Só o autor edita o curso." }, { status: 403 });
  return NextResponse.json({ error: r.erro ?? "Dados inválidos." }, { status: 422 });
}
