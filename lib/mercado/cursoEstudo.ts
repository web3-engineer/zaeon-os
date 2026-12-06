/**
 * lib/mercado/cursoEstudo.ts — LER o curso que nasceu de um estudo revisado (a cópia congelada de lib/estudo/publicarCurso)
 * e as lições dele pra prova corrigida no servidor (cursoId "estudo:<id>"). Banco por parâmetro.
 *   - prévia (todo mundo, até sem login): título, resumo, autor, preço e a árvore SÓ com os títulos;
 *   - quem comprou (Compra confirmada) ou o dono: os arquivos da versão ATUAL do curso e a prova sem gabarito;
 *   - retirado: some pros outros (nem a prévia); quem comprou e o dono continuam lendo e fazendo a prova.
 * O gabarito (`provas`) e o `meta.arquivo` do Studio (extensão e Content-Type do binário copiado) nunca saem daqui.
 */
import { questaoDoCru, type LicaoCurada, type QuestaoProva } from "@/lib/forja/licaoCurada";
import { provaPublica, type LicaoPublica } from "@/lib/quest/prova";
import { comprouCursoEstudo } from "./compra";
import type { NoEstudo } from "@/lib/estudo/tipos";

export const CURSO_ESTUDO_PREFIXO = "estudo:";
export const cursoIdDoEstudo = (id: string) => `${CURSO_ESTUDO_PREFIXO}${id}`;

const OID = /^[a-f0-9]{24}$/i;

type CursoRow = { id: string; autorId: string; slug: string; titulo: string; resumo: string; precoUsd: number; arvore: unknown; provas: unknown; versao: number; status: string };
export type ArquivoCursoRow = { id: string; cursoId: string; versao: number; noId: string; nome: string; tipo: string; lang: string | null; conteudo: string; ref: unknown; meta: unknown; ordem: number };

export type DbCursoEstudo = {
  cursoEstudo: { findUnique(a: { where: { slug: string } | { id: string } }): Promise<CursoRow | null> };
  cursoEstudoArquivo: {
    findMany(a: { where: { cursoId: string; versao: number }; orderBy: { ordem: "asc" } }): Promise<ArquivoCursoRow[]>;
    findFirst(a: { where: { id: string; cursoId: string; versao: number } }): Promise<ArquivoCursoRow | null>;
    count(a: { where: { cursoId: string; versao: number } }): Promise<number>;
  };
  compra: { count(a: { where: Record<string, unknown> }): Promise<number> };
  user: { findUnique(a: { where: { id: string }; select: { name: true } }): Promise<{ name: string | null } | null> };
};

export type Acesso = "dono" | "comprou" | "nao";
/** `studio: true` = cópia de um artefato do Studio: o conteúdo vem de /api/mercado/estudos/[slug]/arquivos/[id] */
export type ArquivoLeitor = { id: string; noId: string; nome: string; tipo: string; lang?: string; conteudo: string; ref?: Record<string, unknown>; studio?: true };
export type Previa = { slug: string; titulo: string; resumo: string; autor: string; precoUsd: number; arvore: NoEstudo[]; licoes: number; arquivos: number };
export type LeituraCurso =
  | { ok: true; prévia: Previa; acesso: Acesso; cursoId?: string; arquivos?: ArquivoLeitor[]; provas?: Record<string, LicaoPublica> }
  | { ok: false };

/** só os títulos (a cópia já sai limpa da publicação; aqui garante de novo, sem confiar no JSON) */
function soTitulos(x: unknown): NoEstudo[] {
  if (!Array.isArray(x)) return [];
  return x.filter((n): n is Record<string, unknown> => !!n && typeof n === "object").map((n) => ({
    id: String(n.id ?? ""),
    tipo: (n.tipo === "modulo" || n.tipo === "licao" || n.tipo === "pasta" ? n.tipo : "pasta") as NoEstudo["tipo"],
    titulo: String(n.titulo ?? ""),
    filhos: soTitulos(n.filhos),
  }));
}
const contarLicoes = (ns: NoEstudo[]): number => ns.reduce((s, n) => s + (n.tipo === "licao" ? 1 : 0) + contarLicoes(n.filhos), 0);

/** `provas` do curso → as lições com gabarito (pro servidor). Lição sem nenhuma pergunta válida fica de fora. */
function licoesDe(provas: unknown): Record<string, LicaoCurada> {
  const out: Record<string, LicaoCurada> = {};
  if (!provas || typeof provas !== "object" || Array.isArray(provas)) return out;
  for (const [noId, v] of Object.entries(provas as Record<string, unknown>)) {
    const p = (v && typeof v === "object" ? v : {}) as { estudo?: unknown; prova?: unknown };
    const prova = (Array.isArray(p.prova) ? p.prova : []).map((q) => questaoDoCru(q as never)).filter((q): q is QuestaoProva => q !== null);
    if (prova.length) out[noId] = { estudo: typeof p.estudo === "string" ? p.estudo : "", prova };
  }
  return out;
}

async function acessoDe(db: Pick<DbCursoEstudo, "compra">, userId: string | null, c: CursoRow): Promise<Acesso> {
  if (!userId) return "nao";
  if (c.autorId === userId) return "dono";
  return (await comprouCursoEstudo(db, userId, c.id)) ? "comprou" : "nao";
}

/** o curso pelo slug + quem é a pessoa nele; retirado sem acesso = como se não existisse */
async function abrir(db: DbCursoEstudo, userId: string | null, slug: string): Promise<{ c: CursoRow; acesso: Acesso } | null> {
  if (typeof slug !== "string" || !slug) return null;
  const c = await db.cursoEstudo.findUnique({ where: { slug } });
  if (!c) return null;
  const acesso = await acessoDe(db, userId, c);
  if (c.status !== "publicado" && acesso === "nao") return null;
  return { c, acesso };
}

const paraLeitor = (r: ArquivoCursoRow): ArquivoLeitor => ({
  id: r.id, noId: r.noId, nome: r.nome, tipo: r.tipo,
  ...(r.lang ? { lang: r.lang } : {}),
  conteudo: r.conteudo ?? "",
  ...(r.ref && typeof r.ref === "object" && !Array.isArray(r.ref) ? { ref: r.ref as Record<string, unknown> } : {}),
  // só a marca: o meta (com o `arquivo` interno) fica no servidor
  ...(r.meta && typeof r.meta === "object" && (r.meta as { tipo?: unknown }).tipo === "studio" ? { studio: true as const } : {}),
});

export async function cursoEstudoParaLeitor(db: DbCursoEstudo, userId: string | null, slug: string): Promise<LeituraCurso> {
  const a = await abrir(db, userId, slug);
  if (!a) return { ok: false };
  const { c, acesso } = a;
  const arvore = soTitulos(c.arvore);
  const autor = (await db.user.findUnique({ where: { id: c.autorId }, select: { name: true } }))?.name?.trim() || "Autor";
  const versao = { cursoId: c.id, versao: c.versao };
  const base = { slug: c.slug, titulo: c.titulo, resumo: c.resumo, autor, precoUsd: c.precoUsd, arvore, licoes: contarLicoes(arvore) };
  if (acesso === "nao") return { ok: true, prévia: { ...base, arquivos: await db.cursoEstudoArquivo.count({ where: versao }) }, acesso };

  const rows = await db.cursoEstudoArquivo.findMany({ where: versao, orderBy: { ordem: "asc" } });
  const provas: Record<string, LicaoPublica> = {};
  for (const [noId, l] of Object.entries(licoesDe(c.provas))) provas[noId] = provaPublica(l);
  return { ok: true, prévia: { ...base, arquivos: rows.length }, acesso, cursoId: cursoIdDoEstudo(c.id), arquivos: rows.map(paraLeitor), provas };
}

/** um arquivo da versão atual pra quem tem acesso (a rota decide o que servir dele); senão null */
export async function arquivoDoCurso(
  db: DbCursoEstudo, userId: string | null, slug: string, arquivoId: string,
): Promise<{ cursoId: string; arquivo: ArquivoCursoRow } | null> {
  if (!userId || typeof arquivoId !== "string" || !OID.test(arquivoId)) return null;
  const a = await abrir(db, userId, slug);
  if (!a || a.acesso === "nao") return null;
  const arquivo = await db.cursoEstudoArquivo.findFirst({ where: { id: arquivoId, cursoId: a.c.id, versao: a.c.versao } });
  return arquivo ? { cursoId: a.c.id, arquivo } : null;
}

/** as lições (com gabarito, só no servidor) pra prova: como licoesDoCursoComprado (lib/mercado/provaAutor) */
export async function licoesDoCursoEstudoComprado(
  db: Pick<DbCursoEstudo, "cursoEstudo" | "compra">, userId: string, cursoId: string,
): Promise<{ ok: true; cursoId: string; titulo: string; licoesPorNo: Record<string, LicaoCurada> } | { ok: false; code: "nao_existe" | "nao_comprado" | "autor" }> {
  if (typeof cursoId !== "string" || !cursoId.startsWith(CURSO_ESTUDO_PREFIXO)) return { ok: false, code: "nao_existe" };
  const id = cursoId.slice(CURSO_ESTUDO_PREFIXO.length);
  if (!OID.test(id)) return { ok: false, code: "nao_existe" };
  const c = await db.cursoEstudo.findUnique({ where: { id } });
  if (!c) return { ok: false, code: "nao_existe" };
  if (c.autorId === userId) return { ok: false, code: "autor" };
  // retirado continua valendo pra quem comprou (não precisa olhar o status: só quem comprou chega aqui)
  if (!(await comprouCursoEstudo(db, userId, c.id))) return { ok: false, code: "nao_comprado" };
  const licoesPorNo = licoesDe(c.provas);
  if (!Object.keys(licoesPorNo).length) return { ok: false, code: "nao_existe" };
  return { ok: true, cursoId: cursoIdDoEstudo(c.id), titulo: `Curso: ${c.titulo}`, licoesPorNo };
}
