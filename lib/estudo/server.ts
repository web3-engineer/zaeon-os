/**
 * lib/estudo/server — o repositório do ESTUDO como artefato (db injetado, papéis pelas funções puras da cartolina).
 * Sem papel = null / "nao_existe" (nunca revela que o estudo existe). Os testes usam um db falso em memória.
 */
import { papelDe, podeAdministrar, podeEscrever, podeLer, type Papel } from "@/lib/cartolina/access";
import { ErroArvore, idsDosNos, validarArvore } from "./arvore";
import type { NoEstudo, RefArquivo, TipoArquivo } from "./tipos";
import { licoesEmOrdem } from "./progressoAluno";

export type EstudoRow = { id: string; ownerId: string; titulo: string; arvore: unknown; rev: number; status: string; createdAt: Date; updatedAt: Date;
  /** estudo do grupo gerado pela IA (fatia 2); ausentes nos antigos */
  coletivo?: boolean | null; dominio?: string | null; mapa?: unknown; geracao?: unknown };
export type ArquivoRow = {
  id: string; estudoId: string; noId: string; nome: string; tipo: string; conteudo: string | null; lang: string | null; ref: unknown;
  origem: string; autorId: string; conversaId: string | null; chave: string; createdAt: Date;
};
type Obj = Record<string, unknown>;
/** o pedaço do Prisma que o repositório usa (injetável nos testes) */
export type EstudoDb = {
  estudo: {
    findUnique(a: { where: { id: string } }): Promise<EstudoRow | null>;
    findMany(a: { where: Obj; orderBy?: Obj; take?: number }): Promise<EstudoRow[]>;
    create(a: { data: { ownerId: string; titulo: string; arvore: never } }): Promise<EstudoRow>;
    updateMany(a: { where: { id: string; rev: number }; data: { arvore: never; rev: number } }): Promise<{ count: number }>;
    update(a: { where: { id: string }; data: { titulo: string } }): Promise<unknown>;
    delete(a: { where: { id: string } }): Promise<unknown>;
  };
  conviteEstudo: { deleteMany(a: { where: { estudoId: string } }): Promise<unknown> };
  conversation: { updateMany(a: { where: { estudoId: string }; data: { estudoId: null; noId: null } }): Promise<unknown> };
  estudoMembro: {
    findUnique(a: { where: { estudoId_userId: { estudoId: string; userId: string } } }): Promise<{ papel: string } | null>;
    findMany(a: { where: { userId: string } | { estudoId: { in: string[] } } }): Promise<{ estudoId: string; papel: string; userId?: string }[]>;
    deleteMany(a: { where: { estudoId: string } }): Promise<unknown>;
  };
  estudoArquivo: {
    findUnique(a: { where: { id: string } }): Promise<ArquivoRow | null>;
    findFirst(a: { where: { estudoId: string; chave: string } }): Promise<ArquivoRow | null>;
    findMany(a: { where: Obj; orderBy?: Obj }): Promise<ArquivoRow[]>;
    create(a: { data: Omit<ArquivoRow, "id" | "createdAt"> }): Promise<ArquivoRow>;
    update(a: { where: { id: string }; data: Partial<Pick<ArquivoRow, "noId" | "nome" | "conteudo">> }): Promise<ArquivoRow>;
    delete(a: { where: { id: string } }): Promise<unknown>;
    deleteMany(a: { where: { estudoId: string } }): Promise<unknown>;
  };
  user: { findMany(a: { where: { id: { in: string[] } }; select: { id: true; name: true } }): Promise<{ id: string; name: string | null }[]> };
  /** o curso publicado do estudo (peça 2): apagar o estudo só o retira, nunca apaga a cópia */
  cursoEstudo?: { updateMany(a: { where: { estudoId: string }; data: { status: "retirado" } }): Promise<unknown> };
  /** as revisões dos agentes saem junto com o estudo (o curso publicado guarda a própria cópia da prova) */
  estudoRevisao?: { deleteMany(a: { where: { estudoId: string } }): Promise<unknown> };
  /** o conselho do estudo (opcionais: bancos de teste antigos não têm): apagar o estudo leva as linhas dele */
  conselhoEstudo?: { deleteMany(a: { where: { estudoId: string } }): Promise<{ count: number }> };
  conselhoNo?: { deleteMany(a: { where: { estudoId: string } }): Promise<unknown> };
  conselhoFala?: { deleteMany(a: { where: { estudoId: string } }): Promise<unknown> };
  conselhoPadrinho?: { deleteMany(a: { where: { estudoId: string } }): Promise<unknown> };
  conselhoContato?: { deleteMany(a: { where: { estudoId: string } }): Promise<unknown> };
  $runCommandRaw?(cmd: Record<string, unknown>): Promise<unknown>;
};
export const prismaDb = async () => (await import("@/src/lib/prisma")).prisma as unknown as EstudoDb;

const TETO_LISTA = 100;
const primeiroNome = (n?: string | null) => (n ?? "").trim().split(/\s+/)[0] || undefined;
const arvoreDe = (e: Pick<EstudoRow, "arvore">): NoEstudo[] => { try { return validarArvore(e.arvore); } catch { return []; } };

/** `licaoIds`: as lições do estudo, na ordem (#926: a rota cruza com o progresso da pessoa e não devolve os ids) */
export type ResumoEstudo = { id: string; titulo: string; ownerId: string; donoNome?: string; papel: Papel; updatedAt: Date; licaoIds: string[];
  /** #930: os nomes das lições, na mesma ordem (o "Continuar" diz em qual lição a pessoa está) */
  licaoTitulos: string[];
  /** dez/2026 (a pasta do estudo): quem estuda junto, sem contar quem pede (primeiros nomes, o dono na frente) e quantos são ao todo */
  autores: string[]; pessoas: number;
  /** os módulos do estudo, na ordem: é "o que se estuda ali" */
  modulos: string[] };
export type ArquivoComAutor = ArquivoRow & { autorNome?: string };

export async function papelNoEstudo(db: EstudoDb, estudoId: string, userId: string): Promise<{ estudo: EstudoRow; papel: Papel } | null> {
  if (!estudoId || !userId) return null;
  const estudo = await db.estudo.findUnique({ where: { id: estudoId } }).catch(() => null);
  if (!estudo) return null;
  const m = estudo.ownerId === userId ? null : await db.estudoMembro.findUnique({ where: { estudoId_userId: { estudoId, userId } } });
  const papel = papelDe(estudo.ownerId, userId, m?.papel);
  return papel ? { estudo, papel } : null;
}

/** o pedaço do Prisma que `titulosDosEstudos` usa (injetável nos testes) */
export type TitulosDb = {
  estudo: { findMany(a: { where: { id: { in: string[] } }; select: { id: true; titulo: true; ownerId: true } }): Promise<{ id: string; titulo: string; ownerId: string }[]> };
  estudoMembro: { findMany(a: { where: { userId: string; estudoId: { in: string[] } }; select: { estudoId: true; papel: true } }): Promise<{ estudoId: string; papel: string }[]> };
};
/**
 * O nome de cada estudo em que a pessoa TEM papel, em lote (2 consultas, para a lista de conversas — sem N+1).
 * Estudo sem papel (saiu, ou nunca entrou) fica fora: nem o nome dele aparece.
 */
export async function titulosDosEstudos(db: TitulosDb, userId: string, ids: readonly string[]): Promise<Map<string, string>> {
  const unicos = [...new Set(ids.filter(Boolean))];
  const out = new Map<string, string>();
  if (!unicos.length || !userId) return out;
  const [estudos, membros] = await Promise.all([
    db.estudo.findMany({ where: { id: { in: unicos } }, select: { id: true, titulo: true, ownerId: true } }),
    db.estudoMembro.findMany({ where: { userId, estudoId: { in: unicos } }, select: { estudoId: true, papel: true } }),
  ]);
  const papelPorId = new Map(membros.map((m) => [m.estudoId, m.papel]));
  for (const e of estudos) if (papelDe(e.ownerId, userId, papelPorId.get(e.id))) out.set(e.id, e.titulo);
  return out;
}

export async function criarEstudo(db: EstudoDb, a: { ownerId: string; titulo: string; arvore: unknown }): Promise<EstudoRow> {
  const arvore = validarArvore(a.arvore);
  return db.estudo.create({ data: { ownerId: a.ownerId, titulo: a.titulo.trim().slice(0, 120) || "Estudo", arvore: arvore as never } });
}

export async function listarEstudos(db: EstudoDb, userId: string): Promise<ResumoEstudo[]> {
  const membros = await db.estudoMembro.findMany({ where: { userId } });
  const papelPorId = new Map(membros.map((m) => [m.estudoId, m.papel]));
  const estudos = await db.estudo.findMany({
    where: { OR: [{ ownerId: userId }, { id: { in: [...papelPorId.keys()] } }] },
    orderBy: { updatedAt: "desc" },
    take: TETO_LISTA,
  });
  // quem está em cada estudo (a pasta mostra os autores): uma consulta só; se falhar, a lista sai sem os nomes
  const daTurma = new Map<string, string[]>();
  if (estudos.length) {
    const todos = await db.estudoMembro.findMany({ where: { estudoId: { in: estudos.map((e) => e.id) } } }).catch(() => []);
    for (const m of todos) if (m.userId) daTurma.set(m.estudoId, [...(daTurma.get(m.estudoId) ?? []), m.userId]);
  }
  const outros = [...new Set([...estudos.map((e) => e.ownerId), ...[...daTurma.values()].flat()].filter((o) => o !== userId))];
  const nomes = new Map<string, string | null>();
  if (outros.length) (await db.user.findMany({ where: { id: { in: outros } }, select: { id: true, name: true } })).forEach((u) => nomes.set(u.id, u.name));
  const out: ResumoEstudo[] = [];
  for (const e of estudos) {
    const papel = papelDe(e.ownerId, userId, papelPorId.get(e.id));
    if (!papel) continue;
    const licoes = licoesEmOrdem(arvoreDe(e));
    const gente = [...new Set([e.ownerId, ...(daTurma.get(e.id) ?? [])])];
    const autores = gente.filter((g) => g !== userId).map((g) => primeiroNome(nomes.get(g))).filter((n): n is string => !!n).slice(0, 4);
    const modulos = arvoreDe(e).filter((n) => n.tipo === "modulo").map((n) => n.titulo).slice(0, 6);
    out.push({ id: e.id, titulo: e.titulo, ownerId: e.ownerId, donoNome: primeiroNome(nomes.get(e.ownerId)), papel, updatedAt: e.updatedAt, licaoIds: licoes.map((l) => l.no.id), licaoTitulos: licoes.map((l) => l.no.titulo), autores, pessoas: gente.length, modulos });
  }
  return out.sort((x, y) => y.updatedAt.getTime() - x.updatedAt.getTime()).slice(0, TETO_LISTA);
}

export async function lerEstudo(db: EstudoDb, estudoId: string, userId: string): Promise<{ estudo: EstudoRow; arquivos: ArquivoComAutor[]; papel: Papel } | null> {
  const r = await papelNoEstudo(db, estudoId, userId);
  if (!r) return null;
  const rows = await db.estudoArquivo.findMany({ where: { estudoId }, orderBy: { createdAt: "asc" } });
  const ids = [...new Set(rows.map((a) => a.autorId))];
  const nomes = new Map<string, string | null>();
  if (ids.length) (await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).forEach((u) => nomes.set(u.id, u.name));
  return { ...r, arquivos: rows.map((a) => ({ ...a, autorNome: primeiroNome(nomes.get(a.autorId)) })) };
}

/** o que o MAPA do estudo precisa dos arquivos: só onde e quem (nunca o conteúdo, que pode ser grande) */
export type MapaDb = {
  estudoArquivo: { findMany(a: { where: { estudoId: string }; select: { noId: true; autorId: true; createdAt: true } }): Promise<{ noId: string; autorId: string; createdAt: Date }[]> };
};
export type AutorDoMapa = { noId: string; autorId: string; autorNome?: string; criadoEm: number };

/** = lerEstudo, mas leve: os arquivos vêm só com nó, autor e data (projeção no banco) */
export async function lerDadosDoMapa(db: EstudoDb, estudoId: string, userId: string): Promise<{ estudo: EstudoRow; arquivos: AutorDoMapa[]; papel: Papel } | null> {
  const r = await papelNoEstudo(db, estudoId, userId);
  if (!r) return null;
  const rows = await (db as unknown as MapaDb).estudoArquivo.findMany({ where: { estudoId }, select: { noId: true, autorId: true, createdAt: true } });
  const ids = [...new Set(rows.map((a) => a.autorId))];
  const nomes = new Map<string, string | null>();
  if (ids.length) (await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).forEach((u) => nomes.set(u.id, u.name));
  return { ...r, arquivos: rows.map((a) => ({ noId: a.noId, autorId: a.autorId, autorNome: primeiroNome(nomes.get(a.autorId)), criadoEm: new Date(a.createdAt).getTime() })) };
}

export type ResultadoSalvar =
  | { ok: true; rev: number }
  | { ok: false; motivo: "nao_existe" | "sem_permissao" | "invalida" }
  | { ok: false; motivo: "conflito"; atual: { arvore: unknown; rev: number } };

export async function salvarArvore(db: EstudoDb, estudoId: string, userId: string, a: { arvore: unknown; rev: number }): Promise<ResultadoSalvar> {
  const r = await papelNoEstudo(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  if (!podeEscrever(r.papel)) return { ok: false, motivo: "sem_permissao" };
  let arvore: NoEstudo[];
  try { arvore = validarArvore(a.arvore); } catch (e) { if (e instanceof ErroArvore) return { ok: false, motivo: "invalida" }; throw e; }
  const { count } = await db.estudo.updateMany({ where: { id: estudoId, rev: a.rev }, data: { arvore: arvore as never, rev: a.rev + 1 } });
  if (count === 1) return { ok: true, rev: a.rev + 1 };
  const atual = await db.estudo.findUnique({ where: { id: estudoId } });
  if (!atual) return { ok: false, motivo: "nao_existe" };
  return { ok: false, motivo: "conflito", atual: { arvore: atual.arvore, rev: atual.rev } };
}

/** o nome do estudo: dono ou editor; 1–120 caracteres (sem os espaços das pontas) */
export async function renomearEstudo(db: EstudoDb, estudoId: string, userId: string, titulo: string): Promise<{ ok: true; titulo: string } | { ok: false; motivo: "nao_existe" | "sem_permissao" | "invalida" }> {
  const r = await papelNoEstudo(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  if (!podeEscrever(r.papel)) return { ok: false, motivo: "sem_permissao" };
  const limpo = String(titulo ?? "").trim();
  if (!limpo || limpo.length > 120) return { ok: false, motivo: "invalida" };
  await db.estudo.update({ where: { id: estudoId }, data: { titulo: limpo } });
  return { ok: true, titulo: limpo };
}

/** "resumo.md" → "resumo-2.md" (o sufixo vem antes da extensão) */
function nomeLivre(nome: string, usados: Set<string>): string {
  if (!usados.has(nome)) return nome;
  const i = nome.lastIndexOf(".");
  const [base, ext] = i > 0 ? [nome.slice(0, i), nome.slice(i)] : [nome, ""];
  for (let n = 2; ; n++) if (!usados.has(`${base}-${n}${ext}`)) return `${base}-${n}${ext}`;
}

export type NovoArquivo = {
  estudoId: string; noId: string; nome: string; tipo: TipoArquivo; conteudo?: string; lang?: string; ref?: RefArquivo;
  /** "conselho" = ata/registro do Conselho da Sala (o autorId é o dono do estudo: agente não tem ObjectId) */
  origem: "chat" | "voce" | "ia" | "conselho"; autorId: string; conversaId?: string; chave: string;
};
/** quem chama confere o papel (rota / salvar automático); aqui só dedupe por chave, nó existente e nome único no nó */
export async function criarArquivo(db: EstudoDb, a: NovoArquivo): Promise<{ ok: true; id: string; novo: boolean } | { ok: false; motivo: "nao_existe" | "no_invalido" }> {
  const estudo = await db.estudo.findUnique({ where: { id: a.estudoId } });
  if (!estudo) return { ok: false, motivo: "nao_existe" };
  const ja = await db.estudoArquivo.findFirst({ where: { estudoId: a.estudoId, chave: a.chave } });
  if (ja) return { ok: true, id: ja.id, novo: false };
  if (!idsDosNos(arvoreDe(estudo)).has(a.noId)) return { ok: false, motivo: "no_invalido" };
  const doNo = await db.estudoArquivo.findMany({ where: { estudoId: a.estudoId, noId: a.noId } });
  const nome = nomeLivre(a.nome, new Set(doNo.map((x) => x.nome)));
  try {
    const c = await db.estudoArquivo.create({
      data: { estudoId: a.estudoId, noId: a.noId, nome, tipo: a.tipo, conteudo: a.conteudo ?? null, lang: a.lang ?? null, ref: (a.ref ?? null) as never, origem: a.origem, autorId: a.autorId, conversaId: a.conversaId ?? null, chave: a.chave },
    });
    return { ok: true, id: c.id, novo: true };
  } catch (e) {
    if ((e as { code?: string })?.code === "P2002") {
      const existente = await db.estudoArquivo.findFirst({ where: { estudoId: a.estudoId, chave: a.chave } });
      if (existente) return { ok: true, id: existente.id, novo: false };
    }
    throw e;
  }
}

type MotivoEscrita = "nao_existe" | "sem_permissao" | "no_invalido";
async function arquivoEditavel(db: EstudoDb, estudoId: string, userId: string, arquivoId: string): Promise<{ r: { estudo: EstudoRow; papel: Papel }; arq: ArquivoRow } | { motivo: MotivoEscrita }> {
  const r = await papelNoEstudo(db, estudoId, userId);
  if (!r) return { motivo: "nao_existe" };
  if (!podeEscrever(r.papel)) return { motivo: "sem_permissao" };
  const arq = await db.estudoArquivo.findUnique({ where: { id: arquivoId } });
  if (!arq || arq.estudoId !== estudoId) return { motivo: "nao_existe" };
  return { r, arq };
}

export async function moverArquivo(db: EstudoDb, estudoId: string, userId: string, arquivoId: string, noId: string): Promise<{ ok: true } | { ok: false; motivo: MotivoEscrita }> {
  const x = await arquivoEditavel(db, estudoId, userId, arquivoId);
  if ("motivo" in x) return { ok: false, motivo: x.motivo };
  if (!idsDosNos(arvoreDe(x.r.estudo)).has(noId)) return { ok: false, motivo: "no_invalido" };
  const doNo = await db.estudoArquivo.findMany({ where: { estudoId, noId } });
  const nome = nomeLivre(x.arq.nome, new Set(doNo.filter((o) => o.id !== arquivoId).map((o) => o.nome)));
  await db.estudoArquivo.update({ where: { id: arquivoId }, data: { noId, nome } });
  return { ok: true };
}

export async function renomearArquivo(db: EstudoDb, estudoId: string, userId: string, arquivoId: string, nome: string): Promise<{ ok: true; nome: string } | { ok: false; motivo: MotivoEscrita }> {
  const x = await arquivoEditavel(db, estudoId, userId, arquivoId);
  if ("motivo" in x) return { ok: false, motivo: x.motivo };
  const limpo = nome.trim().slice(0, 120);
  if (!limpo) return { ok: false, motivo: "no_invalido" };
  const doNo = await db.estudoArquivo.findMany({ where: { estudoId, noId: x.arq.noId } });
  const final = nomeLivre(limpo, new Set(doNo.filter((o) => o.id !== arquivoId).map((o) => o.nome)));
  await db.estudoArquivo.update({ where: { id: arquivoId }, data: { nome: final } });
  return { ok: true, nome: final };
}

/** os tipos que a sala escreve à mão (o "+" e o editor): o resto (aula, imagem, Studio, Pesquisa) só abre */
export const TIPOS_EDITAVEIS = ["texto", "diagrama", "codigo"] as const;
export type TipoEditavel = (typeof TIPOS_EDITAVEIS)[number];
export const ehTipoEditavel = (t: unknown): t is TipoEditavel => (TIPOS_EDITAVEIS as readonly unknown[]).includes(t);
/** as linguagens de código que a sala cria (o Visor põe a cerca com elas) */
export const LANGS_CODIGO = ["tsx", "python", "js", "html", "css", "sql"] as const;

/**
 * o conteúdo editado na sala (bloco de notas, lista, diagrama, código): quem escreve no estudo, num arquivo de texto
 * próprio do estudo — o que aponta pro Studio/Pesquisa (ref) ou é aula/imagem não muda por aqui.
 */
export async function editarConteudo(db: EstudoDb, estudoId: string, userId: string, arquivoId: string, conteudo: string): Promise<{ ok: true } | { ok: false; motivo: MotivoEscrita }> {
  const x = await arquivoEditavel(db, estudoId, userId, arquivoId);
  if ("motivo" in x) return { ok: false, motivo: x.motivo };
  const ref = x.arq.ref as { studio?: string; research?: string } | null;
  if (!ehTipoEditavel(x.arq.tipo) || ref?.studio || ref?.research) return { ok: false, motivo: "sem_permissao" };
  await db.estudoArquivo.update({ where: { id: arquivoId }, data: { conteudo } });
  return { ok: true };
}

export async function apagarArquivo(db: EstudoDb, estudoId: string, userId: string, arquivoId: string): Promise<{ ok: true } | { ok: false; motivo: "nao_existe" | "sem_permissao" }> {
  const x = await arquivoEditavel(db, estudoId, userId, arquivoId);
  if ("motivo" in x) return { ok: false, motivo: x.motivo === "no_invalido" ? "nao_existe" : x.motivo };
  await db.estudoArquivo.delete({ where: { id: arquivoId } });
  return { ok: true };
}

/**
 * só o dono apaga; leva arquivos, membros e convites, e solta as conversas presas ao estudo (elas continuam existindo).
 * O curso publicado do estudo só vira `retirado` (sai da vitrine): a cópia é independente e quem comprou continua lendo.
 */
export async function apagarEstudo(db: EstudoDb, estudoId: string, userId: string): Promise<{ ok: true } | { ok: false; motivo: "nao_existe" | "sem_permissao" }> {
  const r = await papelNoEstudo(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  if (!podeAdministrar(r.papel)) return { ok: false, motivo: "sem_permissao" };
  await db.cursoEstudo?.updateMany({ where: { estudoId }, data: { status: "retirado" } });
  await db.conversation.updateMany({ where: { estudoId }, data: { estudoId: null, noId: null } });
  await db.estudoArquivo.deleteMany({ where: { estudoId } });
  await db.estudoRevisao?.deleteMany({ where: { estudoId } }); // nunca os arquivos/binários do curso
  await db.estudoMembro.deleteMany({ where: { estudoId } });
  await db.conviteEstudo.deleteMany({ where: { estudoId } });
  await apagarConselhoDoEstudo(db, estudoId).catch((e) => console.warn("[estudo] conselho não apagado:", estudoId, (e as Error)?.message));
  await db.estudo.delete({ where: { id: estudoId } });
  return { ok: true };
}

/**
 * O conselho vai junto com o estudo: nós, falas, padrinhos, contatos (um fio aberto não responde mais) e, só se havia
 * conselho, as gavetas de memória que ele gravou (Livro, cadernos e o que as pessoas contaram ao padrinho). Os Padrões
 * da plataforma ficam: não apontam para o estudo. Nunca derruba o apagar.
 */
export async function apagarConselhoDoEstudo(db: EstudoDb, estudoId: string): Promise<boolean> {
  if (!/^[a-f0-9]{24}$/i.test(estudoId) || !db.conselhoEstudo) return false;
  await db.conselhoContato?.deleteMany({ where: { estudoId } });
  await db.conselhoPadrinho?.deleteMany({ where: { estudoId } });
  await db.conselhoFala?.deleteMany({ where: { estudoId } });
  await db.conselhoNo?.deleteMany({ where: { estudoId } });
  const r = await db.conselhoEstudo.deleteMany({ where: { estudoId } });
  if (!r?.count) return false;
  await db.$runCommandRaw?.({ delete: "memory_drawers", deletes: [{ q: { sourceRef: estudoId, "meta.origem": "conselho" }, limit: 0 }] });
  return true;
}

/** o db de ligarConversa: o do repositório + o update da conversa */
export type LigarDb = EstudoDb & {
  conversation: EstudoDb["conversation"] & { update(a: { where: { id: string }; data: { estudoId: string; noId: string } }): Promise<unknown> };
};
export type EnsureConversa = (userId: string, surface: "estudos", scopeId: string, opts: object) => Promise<string>;
const ensureDeProducao: EnsureConversa = async (u, s, sc, o) => (await import("@/lib/agent/transcript")).ensureConversation(u, s, sc, o);

/**
 * "Nova conversa nesta lição" / "Escolha onde salvar": a conversa DE QUEM PEDE (userId da sessão) passa a salvar no
 * nó `noId` deste estudo. Cria a conversa se ela ainda não existe (antes da 1ª mensagem). Só quem escreve; o nó tem
 * que existir na árvore.
 */
export async function ligarConversa(
  db: LigarDb, estudoId: string, userId: string, scopeId: string, noId: string, ensure: EnsureConversa = ensureDeProducao,
): Promise<{ ok: true } | { ok: false; motivo: "nao_existe" | "sem_permissao" | "no_invalido" }> {
  const r = await papelNoEstudo(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  if (!podeEscrever(r.papel)) return { ok: false, motivo: "sem_permissao" };
  if (!idsDosNos(arvoreDe(r.estudo)).has(noId)) return { ok: false, motivo: "no_invalido" };
  const id = await ensure(userId, "estudos", scopeId, {});
  await db.conversation.update({ where: { id }, data: { estudoId, noId } });
  return { ok: true };
}

export type ArtefatoRow = { id: string; ownerId: string; kind: string; title: string; status: string; mime: string | null; storageRef: string | null; meta: unknown };
export type TrabalhoRow = { id: string; userId: string; title: string | null; secoes: unknown };
/** o db da leitura pelo estudo: o do repositório + a leitura (só) do artefato do Studio e do trabalho da pesquisa */
export type ConteudoDb = EstudoDb & {
  studioArtifact: { findUnique(a: { where: { id: string } }): Promise<ArtefatoRow | null> };
  researchWork: { findUnique(a: { where: { id: string } }): Promise<TrabalhoRow | null> };
};
export type Secao = { id: string; titulo: string; corpo: string };
export type ConteudoArquivo =
  | { ok: true; tipo: "studio"; arquivo: ArquivoRow; artefato: ArtefatoRow }
  | { ok: true; tipo: "research"; arquivo: ArquivoRow; trabalho: { id: string; titulo: string; secoes: Secao[] } }
  | { ok: false; motivo: "nao_existe" };

const secoesLimpas = (x: unknown): Secao[] => (Array.isArray(x) ? x : []).flatMap((s) => {
  if (!s || typeof s !== "object") return [];
  const o = s as Obj;
  if (typeof o.id !== "string" || (typeof o.titulo !== "string" && typeof o.corpo !== "string")) return [];
  return [{ id: o.id, titulo: typeof o.titulo === "string" ? o.titulo : "", corpo: typeof o.corpo === "string" ? o.corpo : "" }];
});

/**
 * A leitura do arquivo PELO ESTUDO: quem tem papel no estudo (podeLer) lê o artefato do Studio ou o trabalho da pesquisa
 * que o arquivo aponta, mesmo sem ser o dono deles (as rotas do Studio e do TCC continuam só do dono). Só leitura.
 * O arquivo tem que ser deste estudo, e o artefato/trabalho tem que ser de QUEM o salvou aqui (autorId): um ref
 * forjado para o artefato de outra pessoa não abre nada. Qualquer falta = nao_existe (404).
 */
export async function conteudoDoArquivo(db: ConteudoDb, estudoId: string, userId: string, arquivoId: string): Promise<ConteudoArquivo> {
  const nao = { ok: false as const, motivo: "nao_existe" as const };
  const r = await papelNoEstudo(db, estudoId, userId);
  if (!r || !podeLer(r.papel)) return nao;
  const arq = await db.estudoArquivo.findUnique({ where: { id: arquivoId } }).catch(() => null);
  if (!arq || arq.estudoId !== estudoId) return nao;
  const ref = (arq.ref && typeof arq.ref === "object" ? arq.ref : {}) as Obj;
  if (typeof ref.studio === "string" && ref.studio) {
    const art = await db.studioArtifact.findUnique({ where: { id: ref.studio } }).catch(() => null);
    if (!art || art.ownerId !== arq.autorId) return nao;
    return { ok: true, tipo: "studio", arquivo: arq, artefato: art };
  }
  if (typeof ref.research === "string" && ref.research) {
    const w = await db.researchWork.findUnique({ where: { id: ref.research } }).catch(() => null);
    if (!w || w.userId !== arq.autorId) return nao;
    return { ok: true, tipo: "research", arquivo: arq, trabalho: { id: w.id, titulo: w.title ?? "", secoes: secoesLimpas(w.secoes) } };
  }
  return nao;
}
