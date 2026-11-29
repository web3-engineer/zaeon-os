/**
 * lib/publicacao/server.ts — começar o EXAME do Examiner (P4). Banco e efeitos por parâmetro (rota passa o Prisma).
 *   1. o trabalho é da pessoa (senão "nao_existe", sem tocar em nada);
 *   2. tem rascunho de verdade (≥ 600 letras);
 *   3. qual trilha habilita (a do pedido, ou pelo tema) e se ela foi concluída na prova do SERVIDOR (QuestProva, P3);
 *   4. no máximo 3 exames por trabalho em 24 h; um exame aberto do mesmo trabalho é cancelado;
 *   5. o modelo gera 4 perguntas sobre o PRÓPRIO texto; o chat do Examiner abre e recebe a intro + a pergunta 1.
 */
import { esqueletoPorId } from "@/lib/forja/cursoRepo";
import { conteudoCuradoDoCurso } from "@/lib/forja/conteudoCurado";
import { aprovadosDe, type DbQuest } from "@/lib/quest/server";
import { abrirDmAgente, type DbDm } from "@/lib/mensagens/abrirDmAgente";
import { falarComoAgente, type DbFala } from "@/lib/canal/falarComoAgente";
import type { Publicar } from "@/lib/canal/realtime";
import { elegivel, trilhaDoTrabalho, type ModuloTrilha } from "./elegibilidade";
import { gerarPerguntas, textoDoTrabalho, N_PERGUNTAS, type Gen } from "./exame";

export const LIMITE_EXAMES_DIA = 3;
export const MIN_TEXTO = 600;
const DIA_MS = 24 * 3600_000;
export const EXAMINER = { agentKey: "examiner", nome: "Examiner" } as const;

export const MSG = {
  limite: "Você já fez 3 exames hoje para este trabalho. Volte amanhã.",
  semTrilha: "Ainda não há trilha que habilite este tema.",
  llm: "O Examiner não conseguiu preparar as perguntas agora. Tente de novo em instantes.",
  textoCurto: "O trabalho precisa ter pelo menos um rascunho de verdade (umas 600 letras) para o exame.",
} as const;

/** os módulos (id + título) de uma trilha, do conteúdo curado do curso; null se não é trilha */
export function modulosDaTrilha(cursoId: string): ModuloTrilha[] | null {
  const esq = esqueletoPorId(cursoId);
  if (!esq?.quest) return null;
  const curado = conteudoCuradoDoCurso(esq);
  if (!curado) return null;
  return (curado.arvore.raiz.filhos ?? []).filter((f) => curado.licoesPorNo[f.id]).map((f) => ({ id: f.id, titulo: f.titulo }));
}

export const tituloDaTrilha = (cursoId: string): string => esqueletoPorId(cursoId)?.titulo ?? cursoId;

export type WorkRow = { id: string; userId: string; title: string | null; content: string | null; secoes: unknown };

export type DbExame = DbQuest & DbDm & DbFala & {
  researchWork: { findFirst(a: { where: { id: string; userId: string } }): Promise<WorkRow | null> };
  pedidoEstudo: { findUnique(a: { where: { slug: string } }): Promise<{ id: string; cursoId: string | null; status: string } | null> };
  exameAutor: {
    count(a: { where: Record<string, unknown> }): Promise<number>;
    updateMany(a: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
    create(a: { data: Record<string, unknown> }): Promise<{ id: string }>;
  };
};

export type ResultadoInicio =
  | { ok: true; canalId: string; exameId: string }
  | { ok: false; code: "nao_existe" | "sem_trilha" | "limite" | "llm" | "texto_curto" }
  | { ok: false; code: "nao_elegivel"; faltam: ModuloTrilha[]; cursoId: string };

/** o que o modal mostra antes do clique: a trilha, se está habilitado e o que falta */
export async function estadoDaPublicacao(db: DbExame, userId: string, workId: string, pedidoSlug?: string) {
  const w = await db.researchWork.findFirst({ where: { id: workId, userId } });
  if (!w) return null;
  const pedido = pedidoSlug ? await db.pedidoEstudo.findUnique({ where: { slug: pedidoSlug } }) : null;
  const cursoId = trilhaDoTrabalho({ titulo: w.title ?? "", texto: textoDoTrabalho(w), pedidoCursoId: pedido?.cursoId });
  const modulos = cursoId ? modulosDaTrilha(cursoId) : null;
  if (!cursoId || !modulos) return { trilha: null, elegivel: false, faltam: [] as ModuloTrilha[] };
  const e = elegivel(await aprovadosDe(db, userId, cursoId), modulos);
  return { trilha: { cursoId, titulo: tituloDaTrilha(cursoId) }, elegivel: e.ok, faltam: e.faltam };
}

export async function iniciarExame(
  db: DbExame,
  e: { userId: string; workId: string; pedidoSlug?: string; agora?: Date },
  deps: { gen: Gen; publicar: Publicar },
): Promise<ResultadoInicio> {
  const agora = e.agora ?? new Date();
  const w = await db.researchWork.findFirst({ where: { id: e.workId, userId: e.userId } });
  if (!w) return { ok: false, code: "nao_existe" };
  const texto = textoDoTrabalho(w);
  if (texto.trim().length < MIN_TEXTO) return { ok: false, code: "texto_curto" };

  const pedido = e.pedidoSlug ? await db.pedidoEstudo.findUnique({ where: { slug: e.pedidoSlug } }) : null;
  const cursoId = trilhaDoTrabalho({ titulo: w.title ?? "", texto, pedidoCursoId: pedido?.cursoId });
  const modulos = cursoId ? modulosDaTrilha(cursoId) : null;
  if (!cursoId || !modulos) return { ok: false, code: "sem_trilha" };
  const el = elegivel(await aprovadosDe(db, e.userId, cursoId), modulos);
  if (!el.ok) return { ok: false, code: "nao_elegivel", faltam: el.faltam, cursoId };

  const recentes = await db.exameAutor.count({ where: { userId: e.userId, workId: e.workId, createdAt: { gte: new Date(agora.getTime() - DIA_MS) } } });
  if (recentes >= LIMITE_EXAMES_DIA) return { ok: false, code: "limite" };

  const trilha = tituloDaTrilha(cursoId);
  const titulo = (w.title ?? "").trim() || "seu estudo";
  const perguntas = await gerarPerguntas({ titulo, texto, trilha, modulos: modulos.map((m) => m.titulo) }, deps.gen);
  if (!perguntas) return { ok: false, code: "llm" };

  await db.exameAutor.updateMany({ where: { userId: e.userId, workId: e.workId, status: "em_andamento" }, data: { status: "cancelado" } });
  const { canalId } = await abrirDmAgente(db, e.userId, EXAMINER.agentKey, EXAMINER.nome);
  const exame = await db.exameAutor.create({
    data: { userId: e.userId, workId: e.workId, ...(pedido ? { pedidoId: pedido.id } : {}), cursoId, canalId, status: "em_andamento", perguntas, createdAt: agora },
  });
  const falar = (t: string) => falarComoAgente(db, deps.publicar, { canalId, agentKey: EXAMINER.agentKey, nome: EXAMINER.nome, avatar: null, texto: t });
  await falar(`Vamos conferir se o estudo «${titulo}» é seu de verdade: são ${N_PERGUNTAS} perguntas sobre o que você escreveu, uma de cada vez. Responda com suas palavras. Para desistir, escreva *cancelar*.`);
  await falar(`Pergunta 1 de ${N_PERGUNTAS}: ${perguntas[0]}`);
  return { ok: true, canalId, exameId: exame.id };
}
