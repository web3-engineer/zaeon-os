/**
 * GET /api/obras/grafo → o grafo da memória da PESSOA: neurônios (memórias), livros (obras) e sinapses.
 * Só o que é dela (sessão). Ligada por padrão (MEMORIA_OBRAS=0 desliga).
 */
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { entrar, erro } from "@/lib/obras/route-auth";
import { grafoDaPessoa } from "@/lib/obras/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const a = await entrar(req, "obras-grafo");
  if ("response" in a) return a.response;
  try {
    // os lobos ganham o nome do estudo (só os estudos da própria pessoa)
    const estudos = await prisma.estudo.findMany({ where: { ownerId: a.userId }, select: { id: true, titulo: true }, take: 300 }).catch(() => []);
    const grafo = await grafoDaPessoa(a.userId, { nomes: new Map(estudos.map((e) => [e.id, e.titulo])) });
    return NextResponse.json({ grafo });
  } catch { return erro(503, "A memória não respondeu agora. Tente de novo em instantes."); }
}
