/**
 * lib/mercado/cursoAutorServer.ts — criar, editar, publicar e LER o curso do autor (banco por parâmetro).
 * Só o dono de um estudo COM SELO e publicado cria; um curso por estudo; o rascunho sai do agente e começa a US$ 10.
 * Quem não comprou vê os títulos; quem comprou (ou o autor) vê o estudo e a prova — o gabarito nunca sai do servidor.
 */
import { provaPublica, type QuestaoPublica } from "@/lib/quest/prova";
import { aprovadosDe, type DbQuest } from "@/lib/quest/server";
import { slugify } from "@/lib/estudos/vitrineAdmin";
import { tituloDaTrilha } from "@/lib/publicacao/server";
import type { Gen } from "@/lib/publicacao/exame";
import { precoValido } from "./preco";
import { gerarCurso, validarModulos, licoesDoCursoAutor, cursoIdDoAutor, type ModuloCurso } from "./cursoAutor";

export const PRECO_INICIAL_USD = 10;

type PesquisaMin = { id: string; slug: string; titulo: string; contaId: string | null; seloVerificado?: boolean | null; status: string; cursoId?: string | null; partes: unknown };
export type CursoAutorRow = { id: string; autorId: string; pesquisaId: string; slug: string; titulo: string; resumo: string; cursoId: string; precoUsd: number; modulos: unknown; status: string };

export type DbCursoAutor = {
  pesquisaVitrine: { findUnique(a: { where: { slug: string } }): Promise<PesquisaMin | null> };
  cursoAutor: {
    findUnique(a: { where: { slug: string } | { pesquisaId: string } }): Promise<CursoAutorRow | null>;
    create(a: { data: Record<string, unknown> }): Promise<CursoAutorRow>;
    update(a: { where: { id: string }; data: Record<string, unknown> }): Promise<CursoAutorRow>;
  };
  compra: { count(a: { where: Record<string, unknown> }): Promise<number> };
} & Pick<DbQuest, "questProva">;

const textoDaPesquisa = (p: PesquisaMin) =>
  (Array.isArray(p.partes) ? p.partes : [])
    .map((x) => (x && typeof x === "object" ? String((x as { conteudo?: unknown }).conteudo ?? "") : ""))
    .filter(Boolean).join("\n\n");

const modulosDe = (c: CursoAutorRow): ModuloCurso[] => {
  const v = validarModulos(c.modulos);
  return v.ok ? v.modulos : [];
};

export async function estadoParaPesquisa(db: DbCursoAutor, userId: string, pesquisaSlug: string) {
  const p = await db.pesquisaVitrine.findUnique({ where: { slug: pesquisaSlug } });
  if (!p) return { podeCriar: false, curso: null };
  const curso = await db.cursoAutor.findUnique({ where: { pesquisaId: p.id } });
  const souAutor = p.contaId === userId;
  return {
    podeCriar: souAutor && !!p.seloVerificado && p.status === "publicada" && !curso,
    curso: curso && souAutor ? { slug: curso.slug, status: curso.status } : null,   // o botão "Editar curso" é só do autor
  };
}

export async function criarRascunho(db: DbCursoAutor, userId: string, pesquisaSlug: string, deps: { gen: Gen }) {
  const p = await db.pesquisaVitrine.findUnique({ where: { slug: pesquisaSlug } });
  if (!p) return { ok: false as const, code: "nao_existe" as const };
  if (p.contaId !== userId) return { ok: false as const, code: "nao_e_autor" as const };
  if (!p.seloVerificado || p.status !== "publicada" || !p.cursoId) return { ok: false as const, code: "sem_selo" as const };
  const ja = await db.cursoAutor.findUnique({ where: { pesquisaId: p.id } });
  if (ja) return { ok: true as const, slug: ja.slug };
  const modulos = await gerarCurso({ titulo: p.titulo, texto: textoDaPesquisa(p), trilha: tituloDaTrilha(p.cursoId) }, deps.gen);
  if (!modulos) return { ok: false as const, code: "llm" as const };
  const base = slugify(p.titulo) || "curso";
  const sufixo = () => `${base}-${(Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(-6)}`;
  let slug = (await db.cursoAutor.findUnique({ where: { slug: base } })) ? sufixo() : base;
  const dados = { autorId: userId, pesquisaId: p.id, titulo: p.titulo, resumo: "", cursoId: p.cursoId, precoUsd: PRECO_INICIAL_USD, modulos: { modulos }, status: "rascunho" };
  // dois cliques ao mesmo tempo: o índice único (pesquisaId, slug) barra o 2º — ele devolve o curso do 1º, ou tenta outro slug
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      await db.cursoAutor.create({ data: { ...dados, slug } });
      return { ok: true as const, slug };
    } catch (e) {
      const outro = await db.cursoAutor.findUnique({ where: { pesquisaId: p.id } });
      if (outro) return { ok: true as const, slug: outro.slug };
      if (tentativa === 2) throw e;
      slug = sufixo();
    }
  }
  throw new Error("inalcançável");
}

export async function salvarCurso(
  db: DbCursoAutor,
  userId: string,
  slug: string,
  b: { titulo?: unknown; resumo?: unknown; precoUsd?: unknown; modulos?: unknown; publicar?: unknown },
): Promise<{ ok: true } | { ok: false; code: "nao_existe" | "nao_e_autor" | "invalido"; erro?: string }> {
  const c = await db.cursoAutor.findUnique({ where: { slug } });
  if (!c) return { ok: false, code: "nao_existe" };
  if (c.autorId !== userId) return { ok: false, code: "nao_e_autor" };
  const data: Record<string, unknown> = {};
  if (b.titulo !== undefined) {
    const t = typeof b.titulo === "string" ? b.titulo.trim().slice(0, 120) : "";
    if (!t) return { ok: false, code: "invalido", erro: "O curso precisa de um título." };
    data.titulo = t;
  }
  if (b.resumo !== undefined) data.resumo = typeof b.resumo === "string" ? b.resumo.trim().slice(0, 600) : "";
  if (b.precoUsd !== undefined) {
    if (!precoValido(b.precoUsd)) return { ok: false, code: "invalido", erro: "O preço vai de US$ 5 a US$ 20." };
    data.precoUsd = b.precoUsd;
  }
  if (b.modulos !== undefined) {
    const v = validarModulos(b.modulos);
    if (!v.ok) return { ok: false, code: "invalido", erro: v.erro };
    data.modulos = { modulos: v.modulos };
  }
  if (b.publicar === true) {
    const v = validarModulos(data.modulos ?? c.modulos);
    if (!v.ok) return { ok: false, code: "invalido", erro: v.erro };
    if (!precoValido(data.precoUsd ?? c.precoUsd)) return { ok: false, code: "invalido", erro: "O preço vai de US$ 5 a US$ 20." };
    data.status = "publicado";
  }
  if (Object.keys(data).length) await db.cursoAutor.update({ where: { id: c.id }, data });
  return { ok: true };
}

export type ModuloLeitor = { id: string; titulo: string; estudo?: string; prova?: QuestaoPublica[] };

export async function cursoParaLeitor(db: DbCursoAutor, userId: string | null, slug: string) {
  const c = await db.cursoAutor.findUnique({ where: { slug } });
  if (!c) return null;
  const souAutor = !!userId && c.autorId === userId;
  if (c.status !== "publicado" && !souAutor) return null;
  const comprado = !!userId && !souAutor && (await db.compra.count({ where: { userId, cursoAutorId: c.id, status: "confirmada" } })) > 0;
  const mods = modulosDe(c);
  const licoes = licoesDoCursoAutor({ titulo: c.titulo, resumo: c.resumo, modulos: mods });
  const aberto = souAutor || comprado;
  const modulos: ModuloLeitor[] = mods.map((m, i) => {
    const id = `mod:${i}`;
    if (!aberto) return { id, titulo: m.titulo };
    const pub = provaPublica(licoes[id]);
    return { id, titulo: m.titulo, estudo: pub.estudo, prova: pub.prova };
  });
  const cursoId = cursoIdDoAutor(c.id);
  const aprovados = comprado && userId ? [...(await aprovadosDe(db, userId, cursoId))] : [];
  return {
    curso: { slug: c.slug, titulo: c.titulo, resumo: c.resumo, precoUsd: c.precoUsd, trilha: tituloDaTrilha(c.cursoId), cursoId, status: c.status, modulos },
    souAutor, comprado, aprovados,
    ...(souAutor ? { modulosCrus: mods } : {}),
  };
}
