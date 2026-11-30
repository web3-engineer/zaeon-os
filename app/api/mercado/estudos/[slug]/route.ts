/**
 * GET /api/mercado/estudos/[slug] — o curso que nasceu de um estudo revisado (lib/mercado/cursoEstudo).
 *   Sem login (ou sem ter comprado) → { prévia, acesso: "nao" } (só os títulos da árvore e as contagens).
 *   Quem comprou / o dono → { prévia, acesso, arquivos, provas } — os arquivos da versão ATUAL, a prova sem gabarito.
 *   Quem tem acesso também recebe `cursoId` ("estudo:<id>", o da prova).
 *   404: flag desligada, não existe, ou retirado pra quem não comprou. 429: limite de pedidos. 503: banco fora do ar.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { guard } from "@/src/lib/ratelimit";
import { studioUid } from "@/lib/studio/auth";
import { exigirMercado } from "@/lib/mercado/flags";
import { indisponivel } from "@/lib/mercado/resposta";
import { estudoCursoOn } from "@/lib/estudo/flag";
import { cursoEstudoParaLeitor, type DbCursoEstudo } from "@/lib/mercado/cursoEstudo";

const SLUG = /^[a-z0-9-]{1,80}$/;
const naoExiste = () => NextResponse.json({ error: "Not found" }, { status: 404 });

export async function GET(req: Request, { params }: { params: { slug: string } }) {
  const off = exigirMercado(); if (off) return off;
  if (!estudoCursoOn()) return naoExiste();
  if (!SLUG.test(params.slug)) return naoExiste();
  // a prévia é pública (até sem login): o mesmo limite da rota de arquivos
  const rl = await guard(req, "mercado-estudo-previa", "ai-light");
  if (!rl.ok) return rl.response;
  let r: Awaited<ReturnType<typeof cursoEstudoParaLeitor>>;
  try { r = await cursoEstudoParaLeitor(prisma as unknown as DbCursoEstudo, await studioUid(), params.slug); } catch (e) { return indisponivel("ler curso do estudo", e); }
  if (!r.ok) return naoExiste();
  const { ok: _ok, ...corpo } = r;
  return NextResponse.json(corpo, { headers: { "Cache-Control": "no-store" } });
}
