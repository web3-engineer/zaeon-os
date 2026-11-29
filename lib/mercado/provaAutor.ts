/**
 * lib/mercado/provaAutor.ts — as lições de um curso de AUTOR pra correção no servidor (cursoId "autor:<id>").
 * Só quem COMPROU (Compra confirmada) faz a prova; o autor não se gradua no próprio curso; rascunho não existe.
 */
import type { LicaoCurada } from "@/lib/forja/licaoCurada";
import { CURSO_AUTOR_PREFIXO, licoesDoCursoAutor, validarModulos } from "./cursoAutor";

type Db = {
  cursoAutor: { findUnique(a: { where: { id: string } }): Promise<{ id: string; autorId: string; titulo: string; resumo: string; modulos: unknown; status: string } | null> };
  compra: { count(a: { where: Record<string, unknown> }): Promise<number> };
};

export const ehCursoDeAutor = (cursoId: unknown): cursoId is string => typeof cursoId === "string" && cursoId.startsWith(CURSO_AUTOR_PREFIXO);

export async function licoesDoCursoComprado(
  db: Db, userId: string, cursoId: string,
): Promise<{ ok: true; cursoId: string; titulo: string; licoesPorNo: Record<string, LicaoCurada> } | { ok: false; code: "nao_existe" | "nao_comprado" | "autor" }> {
  const id = cursoId.slice(CURSO_AUTOR_PREFIXO.length);
  if (!/^[a-f0-9]{24}$/i.test(id)) return { ok: false, code: "nao_existe" };
  const c = await db.cursoAutor.findUnique({ where: { id } });
  if (!c || c.status !== "publicado") return { ok: false, code: "nao_existe" };
  if (c.autorId === userId) return { ok: false, code: "autor" };
  if (!(await db.compra.count({ where: { userId, cursoAutorId: c.id, status: "confirmada" } }))) return { ok: false, code: "nao_comprado" };
  const v = validarModulos(c.modulos);
  if (!v.ok) return { ok: false, code: "nao_existe" };
  return { ok: true, cursoId, titulo: `Curso de autor: ${c.titulo}`, licoesPorNo: licoesDoCursoAutor({ titulo: c.titulo, resumo: c.resumo, modulos: v.modulos }) };
}
