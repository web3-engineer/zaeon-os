/**
 * GET /api/mercado/compras — o que a pessoa COMPROU na devnet (compra confirmada na rede): { itens: [id], cursos: [slug], estudos: [slug] }.
 * A vitrine usa pra saber o que já é dela (o "conectado" de um item pago vem daqui, não do navegador).
 * Com ESTUDO_CURSO: `estudosRetirados` = o card mínimo dos cursos de estudo comprados que NÃO estão publicados (o dono
 * retirou ou apagou o estudo) — a vitrine pública não lista esses, e quem comprou continua lendo por este card.
 * Anônimo → listas vazias · 404 marketplace desligado · 503 banco fora.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { studioUid } from "@/lib/studio/auth";
import { exigirMercado } from "@/lib/mercado/flags";
import { indisponivel } from "@/lib/mercado/resposta";
import { estudoCursoOn } from "@/lib/estudo/flag";
import { cursoEstudoRetiradoParaUI } from "@/lib/mercado/vitrine";

export async function GET() {
  const off = exigirMercado(); if (off) return off;
  const uid = await studioUid();
  if (!uid) return NextResponse.json(estudoCursoOn() ? { itens: [], cursos: [], estudos: [], estudosRetirados: [] } : { itens: [], cursos: [], estudos: [] });
  try {
    const compras = await prisma.compra.findMany({ where: { userId: uid, status: "confirmada" }, select: { itemId: true, cursoAutorId: true, cursoEstudoId: true } });
    const idsCursos = compras.map((c) => c.cursoAutorId).filter((x): x is string => !!x);
    const cursos = idsCursos.length ? await prisma.cursoAutor.findMany({ where: { id: { in: idsCursos } }, select: { slug: true } }) : [];
    const idsEstudos = compras.map((c) => c.cursoEstudoId).filter((x): x is string => !!x);
    const curso = estudoCursoOn();
    const estudos = idsEstudos.length
      ? await prisma.cursoEstudo.findMany({
        where: { id: { in: idsEstudos } },
        select: curso ? { slug: true, titulo: true, resumo: true, precoUsd: true, arvore: true, autorId: true, status: true } : { slug: true },
      }) as { slug: string; titulo?: string; resumo?: string; precoUsd?: number; arvore?: unknown; autorId?: string; status?: string }[]
      : [];
    const corpo: Record<string, unknown> = { itens: [...new Set(compras.map((c) => c.itemId).filter((x): x is string => !!x))], cursos: cursos.map((c) => c.slug), estudos: estudos.map((c) => c.slug) };
    if (curso) corpo.estudosRetirados = await retirados(estudos).catch(() => []); // falhar aqui não derruba as compras
    return NextResponse.json(corpo, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return indisponivel("compras", e);
  }
}

/** os comprados fora da vitrine (status ≠ publicado) como card mínimo, com o nome do autor */
async function retirados(linhas: { slug: string; titulo?: string; resumo?: string; precoUsd?: number; arvore?: unknown; autorId?: string; status?: string }[]) {
  const fora = linhas.filter((l) => l.status !== "publicado");
  if (!fora.length) return [];
  const autores = await prisma.user.findMany({ where: { id: { in: [...new Set(fora.map((l) => l.autorId ?? ""))] } }, select: { id: true, name: true } });
  const nome = new Map(autores.map((a) => [a.id, a.name?.trim() || "Autor"]));
  return fora.map((l) => cursoEstudoRetiradoParaUI(
    { slug: l.slug, titulo: l.titulo ?? "", resumo: l.resumo ?? "", precoUsd: l.precoUsd ?? 0, arvore: l.arvore, autorId: l.autorId ?? "" },
    nome.get(l.autorId ?? "") ?? "Autor",
  ));
}
