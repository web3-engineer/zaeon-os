import { NextResponse } from "next/server";
import { prismaDb } from "@/lib/estudo/server";
import { estadoDoEstudo, genRevisor, revisarEstudo, type RevisaoDb } from "@/lib/estudo/revisaoServer";
import { entrarNoEstudoCurso, falhaEstudo, invalido, naoExiste } from "@/lib/estudo/rota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // até 5 lições em série por pedido (MAX_LICOES_POR_PEDIDO), 60 s por chamada ao modelo

const NO = /^[\w-]{1,64}$/;

/** revisar com os agentes (só o dono): { academico, noId? } */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudoCurso(req, "revisao", "ai-heavy"); if ("response" in a) return a.response;
  const body = await req.json().catch(() => null);
  if (!body || typeof body.academico !== "boolean") return invalido();
  if (body.noId !== undefined && (typeof body.noId !== "string" || !NO.test(body.noId))) return invalido();
  const db = (await prismaDb()) as unknown as RevisaoDb;
  const r = await revisarEstudo(db, params.id, a.userId, { academico: body.academico, noId: body.noId }, { gen: genRevisor });
  if (!r.ok) return falhaEstudo(r.motivo);
  return NextResponse.json(r.limite ? { licoes: r.licoes, limite: true } : { licoes: r.licoes });
}

/** o estado da revisão (quem pode ler) */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudoCurso(req, "revisao-ler"); if ("response" in a) return a.response;
  const s = await estadoDoEstudo((await prismaDb()) as unknown as RevisaoDb, params.id, a.userId);
  if (!s) return naoExiste();
  return NextResponse.json({ estados: Object.fromEntries(s.estados), academico: s.academico, pronto: s.pronto, curso: s.curso });
}
