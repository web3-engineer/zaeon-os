/**
 * GET /api/mercado/compras — o que a pessoa COMPROU na devnet (compra confirmada na rede): { itens: [id], cursos: [slug], estudos: [slug] }.
 * A vitrine usa pra saber o que já é dela (o "conectado" de um item pago vem daqui, não do navegador).
 * Anônimo → listas vazias · 404 marketplace desligado · 503 banco fora.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { studioUid } from "@/lib/studio/auth";
import { exigirMercado } from "@/lib/mercado/flags";
import { indisponivel } from "@/lib/mercado/resposta";

export async function GET() {
  const off = exigirMercado(); if (off) return off;
  const uid = await studioUid();
  if (!uid) return NextResponse.json({ itens: [], cursos: [], estudos: [] });
  try {
    const compras = await prisma.compra.findMany({ where: { userId: uid, status: "confirmada" }, select: { itemId: true, cursoAutorId: true, cursoEstudoId: true } });
    const idsCursos = compras.map((c) => c.cursoAutorId).filter((x): x is string => !!x);
    const cursos = idsCursos.length ? await prisma.cursoAutor.findMany({ where: { id: { in: idsCursos } }, select: { slug: true } }) : [];
    const idsEstudos = compras.map((c) => c.cursoEstudoId).filter((x): x is string => !!x);
    const estudos = idsEstudos.length ? await prisma.cursoEstudo.findMany({ where: { id: { in: idsEstudos } }, select: { slug: true } }) : [];
    return NextResponse.json(
      { itens: [...new Set(compras.map((c) => c.itemId).filter((x): x is string => !!x))], cursos: cursos.map((c) => c.slug), estudos: estudos.map((c) => c.slug) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return indisponivel("compras", e);
  }
}
