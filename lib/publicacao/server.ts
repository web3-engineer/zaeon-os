/**
 * lib/publicacao/server.ts — começar o EXAME do Examiner (P4). Banco e efeitos por parâmetro (rota passa o Prisma).
 *   1. o trabalho é da pessoa (senão "nao_existe", sem tocar em nada);
 *   2. tem rascunho de verdade (≥ 600 letras);
 *   3. qual trilha habilita (a do pedido, ou pelo tema) e se ela foi concluída na prova do SERVIDOR (QuestProva, P3);
 *   4. no máximo 3 exames por trabalho e 6 por pessoa em 24 h (a tentativa é gravada ANTES do modelo e recontada);
 *      os outros exames abertos da pessoa são cancelados; o pedido do link tem que poder receber o estudo;
 *   5. o modelo gera 4 perguntas sobre o PRÓPRIO texto; o chat do Examiner abre e recebe a intro + a pergunta 1.
 */
import { esqueletoPorId } from "@/lib/forja/cursoRepo";
import { conteudoCuradoDoCurso } from "@/lib/forja/conteudoCurado";
import { aprovadosDe, type DbQuest } from "@/lib/quest/server";
import { abrirDmAgente, type DbDm } from "@/lib/mensagens/abrirDmAgente";
import { falarComoAgente, type DbFala } from "@/lib/canal/falarComoAgente";
import type { Publicar } from "@/lib/canal/realtime";
import { elegivel, trilhaDoTrabalho, type ModuloTrilha } from "./elegibilidade";
import { gerarPerguntas, textoDoTrabalho, hashDoTexto, N_PERGUNTAS, type Gen } from "./exame";
import { cursoDoTema } from "@/lib/pedidos/pedidos";
import { questsAtivas } from "@/lib/pedidos/quests";

export const LIMITE_EXAMES_DIA = 3;          // por trabalho
export const LIMITE_EXAMES_PESSOA_DIA = 6;   // por pessoa, somando os trabalhos (duplicar o trabalho não dá exame extra)
export const MIN_TEXTO = 600;
const DIA_MS = 24 * 3600_000;
export const EXAMINER = { agentKey: "examiner", nome: "Examiner" } as const;

export const MSG = {
  pedidoInvalido: "Este pedido não pode receber este estudo: ele já foi fechado, foi assumido por outra pessoa ou é de outro tema.",
  limite: "Você chegou ao limite de exames de hoje (3 por trabalho, 6 no total). Volte amanhã.",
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
  pedidoEstudo: {
    findUnique(a: { where: { slug: string } }): Promise<PedidoMin | null>;
    findFirst(a: { where: Record<string, unknown> }): Promise<PedidoMin | null>;
  };
  exameAutor: {
    count(a: { where: Record<string, unknown> }): Promise<number>;
    updateMany(a: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
    create(a: { data: Record<string, unknown> }): Promise<{ id: string }>;
    update(a: { where: { id: string }; data: Record<string, unknown> }): Promise<unknown>;
    delete(a: { where: { id: string } }): Promise<unknown>;
  };
};

type PedidoMin = { id: string; cursoId: string | null; status: string; responsavelId?: string | null };

/** um pedido pode receber o estudo desta pessoa? aberto, ou assumido POR ELA */
const pedidoServe = (p: PedidoMin, userId: string) => p.status === "aberto" || (p.status === "assumido" && p.responsavelId === userId);

export type ResultadoInicio =
  | { ok: true; canalId: string; exameId: string }
  | { ok: false; code: "nao_existe" | "sem_trilha" | "limite" | "llm" | "texto_curto" | "pedido_invalido" }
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
  e: { userId: string; workId: string; pedidoSlug?: string; resumo?: string; nicho?: string; agora?: Date },
  deps: { gen: Gen; publicar: Publicar },
): Promise<ResultadoInicio> {
  const agora = e.agora ?? new Date();
  const w = await db.researchWork.findFirst({ where: { id: e.workId, userId: e.userId } });
  if (!w) return { ok: false, code: "nao_existe" };
  const texto = textoDoTrabalho(w);
  if (texto.trim().length < MIN_TEXTO) return { ok: false, code: "texto_curto" };

  // o pedido do link: tem que poder receber o estudo (aberto, ou assumido por mim) E ser do tema do trabalho
  let pedido: PedidoMin | null = null;
  if (e.pedidoSlug) {
    pedido = await db.pedidoEstudo.findUnique({ where: { slug: e.pedidoSlug } });
    const doTema = cursoDoTema(`${w.title ?? ""} ${texto.slice(0, 2_000)}`, questsAtivas());
    if (!pedido || !pedido.cursoId || !pedidoServe(pedido, e.userId) || doTema !== pedido.cursoId) return { ok: false, code: "pedido_invalido" };
  }
  const cursoId = trilhaDoTrabalho({ titulo: w.title ?? "", texto, pedidoCursoId: pedido?.cursoId });
  const modulos = cursoId ? modulosDaTrilha(cursoId) : null;
  if (!cursoId || !modulos) return { ok: false, code: "sem_trilha" };
  const el = elegivel(await aprovadosDe(db, e.userId, cursoId), modulos);
  if (!el.ok) return { ok: false, code: "nao_elegivel", faltam: el.faltam, cursoId };
  // sem pedido no link: o pedido que ESTA pessoa assumiu nesta trilha entra sozinho
  if (!pedido) pedido = await db.pedidoEstudo.findFirst({ where: { status: "assumido", responsavelId: e.userId, cursoId } });

  // limite ATÔMICO: grava a tentativa ("preparando") ANTES do modelo e reconta; quem estourou desfaz a sua
  const desde = { gte: new Date(agora.getTime() - DIA_MS) };
  const porTrabalho = { userId: e.userId, workId: e.workId, createdAt: desde };
  const porPessoa = { userId: e.userId, createdAt: desde };
  if ((await db.exameAutor.count({ where: porTrabalho })) >= LIMITE_EXAMES_DIA || (await db.exameAutor.count({ where: porPessoa })) >= LIMITE_EXAMES_PESSOA_DIA) return { ok: false, code: "limite" };
  const { canalId } = await abrirDmAgente(db, e.userId, EXAMINER.agentKey, EXAMINER.nome);
  const exame = await db.exameAutor.create({
    data: {
      userId: e.userId, workId: e.workId, ...(pedido ? { pedidoId: pedido.id } : {}), cursoId, canalId, status: "preparando", perguntas: [],
      textoHash: hashDoTexto(texto), resumo: (e.resumo ?? "").slice(0, 4_000), nicho: (e.nicho ?? "").slice(0, 60), createdAt: agora,
    },
  });
  if ((await db.exameAutor.count({ where: porTrabalho })) > LIMITE_EXAMES_DIA || (await db.exameAutor.count({ where: porPessoa })) > LIMITE_EXAMES_PESSOA_DIA) {
    await db.exameAutor.delete({ where: { id: exame.id } }).catch(() => undefined);
    return { ok: false, code: "limite" };
  }

  const trilha = tituloDaTrilha(cursoId);
  const titulo = (w.title ?? "").trim() || "seu estudo";
  const perguntas = await gerarPerguntas({ titulo, texto, trilha, modulos: modulos.map((m) => m.titulo) }, deps.gen);
  if (!perguntas) {
    await db.exameAutor.delete({ where: { id: exame.id } }).catch(() => undefined);   // o modelo falhou: não conta
    return { ok: false, code: "llm" };
  }
  // um exame só por vez nesta conversa: os outros abertos desta pessoa (de qualquer trabalho) saem
  await db.exameAutor.updateMany({ where: { userId: e.userId, status: "em_andamento", id: { not: exame.id } }, data: { status: "cancelado" } });
  await db.exameAutor.update({ where: { id: exame.id }, data: { perguntas, status: "em_andamento" } });
  const falar = (t: string) => falarComoAgente(db, deps.publicar, { canalId, agentKey: EXAMINER.agentKey, nome: EXAMINER.nome, avatar: null, texto: t });
  await falar(`Vamos conferir se o estudo «${titulo}» é seu de verdade: são ${N_PERGUNTAS} perguntas sobre o que você escreveu, uma de cada vez. Responda com suas palavras. Para desistir, escreva *cancelar*.`);
  await falar(`Pergunta 1 de ${N_PERGUNTAS}: ${perguntas[0]}`);
  return { ok: true, canalId, exameId: exame.id };
}
