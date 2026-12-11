/**
 * lib/conselho/server.ts — o repositório do Conselho (db injetado; os testes usam lib/conselho/memoriaDb).
 * Toda leitura passa antes pelo papel da pessoa no estudo: quem não é membro não vê nada (nem que existe).
 */
import { papelNoEstudo, type EstudoDb, type EstudoRow, type ArquivoRow } from "@/lib/estudo/server";
import type { Papel } from "@/lib/cartolina/access";
import type { Registro } from "@/lib/reuniao/registro";
import type { Opcao, Pauta } from "@/lib/reuniao/tipos";
import type { Ficha } from "./ficha";
import type { PapelEspecialista } from "./especialistas";

type Obj = Record<string, unknown>;
export type MembroGuardado = { papel: PapelEspecialista; agentKey: string; tier: "barato" | "forte" };
export type ChamadasHoje = { dia: string; n: number };
export type ConselhoRow = {
  id: string; estudoId: string; ficha: unknown; refIds: string[]; membros: unknown; ciclo: number; nivelAtual: number;
  estado: string; chamadasHoje: unknown; createdAt: Date; updatedAt: Date;
};
export type EstadoNo = "aberto" | "debatendo" | "decidido" | "humano" | "vetado" | "falhou";
export type NoRow = {
  id: string; estudoId: string; ciclo: number; nivel: number; pauta: unknown; opcoes: unknown; registro: unknown;
  estado: string; encerradaPor: string | null; chamadas: number; ataArquivoId: string | null; createdAt: Date; updatedAt: Date;
};
export type FalaRow = { id: string; noId: string; estudoId: string; quem: string; papel: string; rodada: number; texto: string; createdAt: Date };
/** O registro guardado no nó: o registro da reunião + o histórico de vetos e a decisão humana (quando houve). */
export type RegistroGuardado = Registro & {
  vetados?: { motivo: string; por: string; em: number; registro: Registro | null }[];
  decididoPorHumano?: { por: string; em: number; motivo: string };
};

/** O pedaço do Prisma que o Conselho usa (injetável nos testes). */
export type ConselhoDb = {
  estudo: {
    findUnique(a: { where: { id: string } }): Promise<EstudoRow | null>;
    updateMany(a: { where: { id: string; rev: number }; data: { arvore: never; rev: number } }): Promise<{ count: number }>;
  };
  estudoMembro: {
    findUnique(a: { where: { estudoId_userId: { estudoId: string; userId: string } } }): Promise<{ papel: string } | null>;
    findMany(a: { where: { estudoId: string } }): Promise<{ userId: string; papel: string }[]>;
  };
  estudoArquivo: {
    findFirst(a: { where: { estudoId: string; chave: string } }): Promise<ArquivoRow | null>;
    findMany(a: { where: Obj; orderBy?: Obj }): Promise<ArquivoRow[]>;
    create(a: { data: Omit<ArquivoRow, "id" | "createdAt"> }): Promise<ArquivoRow>;
  };
  user: { findMany(a: { where: { id: { in: string[] } }; select: { id: true; name: true } }): Promise<{ id: string; name: string | null }[]> };
  conselhoEstudo: {
    findUnique(a: { where: { estudoId: string } }): Promise<ConselhoRow | null>;
    create(a: { data: Obj }): Promise<ConselhoRow>;
    update(a: { where: { estudoId: string }; data: Obj }): Promise<ConselhoRow>;
  };
  conselhoNo: {
    findUnique(a: { where: { id: string } }): Promise<NoRow | null>;
    findFirst(a: { where: Obj }): Promise<NoRow | null>;
    findMany(a: { where: Obj; orderBy?: Obj }): Promise<NoRow[]>;
    create(a: { data: Obj }): Promise<NoRow>;
    update(a: { where: { id: string }; data: Obj }): Promise<NoRow>;
  };
  conselhoFala: {
    create(a: { data: Omit<FalaRow, "id" | "createdAt"> }): Promise<FalaRow>;
    findMany(a: { where: Obj; orderBy?: Obj; take?: number; skip?: number }): Promise<FalaRow[]>;
    deleteMany(a: { where: { noId: string } }): Promise<unknown>;
  };
};
export const prismaConselho = async () => (await import("@/src/lib/prisma")).prisma as unknown as ConselhoDb;

export const ehUnico = (e: unknown): boolean => (e as { code?: string })?.code === "P2002";
export const membrosDe = (c: Pick<ConselhoRow, "membros">): MembroGuardado[] =>
  (Array.isArray(c.membros) ? c.membros : []).filter((m): m is MembroGuardado => !!m && typeof m === "object" && typeof (m as MembroGuardado).agentKey === "string");
export const fichaDe = (c: Pick<ConselhoRow, "ficha">): Ficha | null => (c.ficha && typeof c.ficha === "object" ? (c.ficha as Ficha) : null);
export const pautaDe = (n: Pick<NoRow, "pauta">): Pauta | null => (n.pauta && typeof (n.pauta as Pauta).titulo === "string" ? (n.pauta as Pauta) : null);
export const opcoesDe = (n: Pick<NoRow, "opcoes">): Opcao[] => (Array.isArray(n.opcoes) ? (n.opcoes as Opcao[]) : []);
export const registroDe = (n: Pick<NoRow, "registro">): RegistroGuardado | null => (n.registro && typeof n.registro === "object" ? (n.registro as RegistroGuardado) : null);

const papel = (db: ConselhoDb, estudoId: string, userId: string) => papelNoEstudo(db as unknown as EstudoDb, estudoId, userId);

export type NoVisto = {
  id: string; ciclo: number; nivel: number; estado: string; titulo: string; perguntas: string[]; opcoes: Opcao[];
  registro: RegistroGuardado | null; encerradaPor: string | null; ataArquivoId: string | null; atualizadoEm: number;
};
const verNo = (n: NoRow): NoVisto => ({
  id: n.id, ciclo: n.ciclo, nivel: n.nivel, estado: n.estado, titulo: pautaDe(n)?.titulo ?? "", perguntas: pautaDe(n)?.perguntas ?? [],
  opcoes: opcoesDe(n), registro: registroDe(n), encerradaPor: n.encerradaPor, ataArquivoId: n.ataArquivoId, atualizadoEm: new Date(n.updatedAt).getTime(),
});

export type ConselhoVisto = {
  papel: Papel;
  conselho: { estado: string; ciclo: number; nivelAtual: number; ficha: Ficha | null; refIds: string[]; membros: MembroGuardado[] } | null;
  nos: NoVisto[];
};
/** O conselho de um estudo, para quem tem papel nele. Sem papel → `null`. */
export async function lerConselho(db: ConselhoDb, estudoId: string, userId: string): Promise<ConselhoVisto | null> {
  const r = await papel(db, estudoId, userId);
  if (!r) return null;
  const c = await db.conselhoEstudo.findUnique({ where: { estudoId } });
  if (!c) return { papel: r.papel, conselho: null, nos: [] };
  const nos = await db.conselhoNo.findMany({ where: { estudoId }, orderBy: { createdAt: "asc" } });
  return {
    papel: r.papel,
    conselho: { estado: c.estado, ciclo: c.ciclo, nivelAtual: c.nivelAtual, ficha: fichaDe(c), refIds: c.refIds ?? [], membros: membrosDe(c) },
    nos: nos.sort((a, b) => a.ciclo - b.ciclo || a.nivel - b.nivel).map(verNo),
  };
}

export const FALAS_POR_PAGINA = 50;
/** Um nó com as falas INTEIRAS, paginadas (o fio do Pusher corta em 1200). */
export async function lerNo(
  db: ConselhoDb, estudoId: string, userId: string, noId: string, o: { pular?: number; limite?: number } = {},
): Promise<{ no: NoVisto; falas: { id: string; quem: string; papel: string; rodada: number; texto: string; em: number }[]; proximo: number | null } | null> {
  if (!(await papel(db, estudoId, userId))) return null;
  const n = await db.conselhoNo.findUnique({ where: { id: noId } }).catch(() => null);
  if (!n || n.estudoId !== estudoId) return null;
  const limite = Math.max(1, Math.min(FALAS_POR_PAGINA, Math.floor(o.limite ?? FALAS_POR_PAGINA)));
  const pular = Math.max(0, Math.floor(o.pular ?? 0));
  const falas = await db.conselhoFala.findMany({ where: { noId }, orderBy: { createdAt: "asc" }, skip: pular, take: limite + 1 });
  return {
    no: verNo(n),
    falas: falas.slice(0, limite).map((f) => ({ id: f.id, quem: f.quem, papel: f.papel, rodada: f.rodada, texto: f.texto, em: new Date(f.createdAt).getTime() })),
    proximo: falas.length > limite ? pular + limite : null,
  };
}

type Falha = { ok: false; motivo: "nao_existe" | "sem_permissao" | "invalida" | "conflito" };

/** L6: o dono do estudo veta uma decisão. O nó fica "vetado" (o registro antigo é guardado) e a rota reabre o nível. */
export async function vetar(
  db: ConselhoDb, estudoId: string, userId: string, noId: string, motivo: string, agora: number,
): Promise<{ ok: true; ciclo: number; nivel: number } | Falha> {
  const r = await papel(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  if (r.papel !== "dono") return { ok: false, motivo: "sem_permissao" };
  const texto = String(motivo ?? "").trim().slice(0, 600);
  if (texto.length < 5) return { ok: false, motivo: "invalida" };
  const n = await db.conselhoNo.findUnique({ where: { id: noId } }).catch(() => null);
  if (!n || n.estudoId !== estudoId) return { ok: false, motivo: "nao_existe" };
  if (n.estado !== "decidido") return { ok: false, motivo: "conflito" };
  // só o ciclo em curso reabre: vetar um nó de um ciclo que já fechou o deixaria "vetado" para sempre (ninguém o roda de novo)
  const c = await db.conselhoEstudo.findUnique({ where: { estudoId } });
  if (!c || n.ciclo !== c.ciclo) return { ok: false, motivo: "conflito" };
  const antigo = registroDe(n);
  const { vetados = [], ...limpo } = antigo ?? ({} as RegistroGuardado);
  const registro = { ...(antigo ?? {}), vetados: [...vetados, { motivo: texto, por: userId, em: agora, registro: antigo ? (limpo as Registro) : null }] };
  await db.conselhoNo.update({ where: { id: noId }, data: { estado: "vetado", registro } });
  return { ok: true, ciclo: n.ciclo, nivel: n.nivel };
}

/** L5: o conselho ficou bloqueado e o nó foi para "humano": o dono do estudo decide. */
export async function decidirComoDono(
  db: ConselhoDb, estudoId: string, userId: string, noId: string, a: { opcaoId?: string; motivo: string }, agora: number,
): Promise<{ ok: true; ciclo: number; nivel: number } | Falha> {
  const r = await papel(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  if (r.papel !== "dono") return { ok: false, motivo: "sem_permissao" };
  const motivo = String(a.motivo ?? "").trim().slice(0, 600);
  if (motivo.length < 5) return { ok: false, motivo: "invalida" };
  const n = await db.conselhoNo.findUnique({ where: { id: noId } }).catch(() => null);
  if (!n || n.estudoId !== estudoId) return { ok: false, motivo: "nao_existe" };
  if (n.estado !== "humano") return { ok: false, motivo: "conflito" };
  const opcoes = opcoesDe(n);
  if (a.opcaoId !== undefined && !opcoes.some((o) => o.id === a.opcaoId)) return { ok: false, motivo: "invalida" };
  const antigo = registroDe(n);
  const registro = { ...(antigo ?? {}), escolhida: a.opcaoId ?? antigo?.escolhida ?? null, decididoPorHumano: { por: userId, em: agora, motivo } };
  await db.conselhoNo.update({ where: { id: noId }, data: { estado: "decidido", registro } });
  return { ok: true, ciclo: n.ciclo, nivel: n.nivel };
}

/**
 * A pessoa apaga O PRÓPRIO Caderno deste estudo: as gavetas do tenant DELA, na sala "acompanhamento" (o que ela contou
 * ao padrinho). Os cadernos dos especialistas (salas "nivel-N", no tenant do dono) e o Livro do Estudo ficam.
 */
export async function apagarMeuCaderno(
  db: { $runCommandRaw(cmd: Record<string, unknown>): Promise<unknown> }, estudoId: string, userId: string,
): Promise<number> {
  if (!/^[a-f0-9]{24}$/i.test(estudoId) || !/^[a-f0-9]{24}$/i.test(userId)) return 0;
  // as gavetas são gravadas pelo driver com `userId` como TEXTO (lib/agent/memory.ts); o model do Prisma diz ObjectId e
  // um `deleteMany` dele não acharia nada. Por isso o comando cru, aceitando as duas formas.
  const r = (await db.$runCommandRaw({ delete: "memory_drawers", deletes: [{
    q: { userId: { $in: [userId, { $oid: userId }] }, wingKind: "agente", room: "acompanhamento", wingLabel: { $regex: `/estudo:${estudoId}$` } }, limit: 0,
  }] })) as { n?: number } | null;
  return Number(r?.n) || 0;
}
