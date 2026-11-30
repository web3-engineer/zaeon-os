/**
 * lib/estudo/revisaoServer — a revisão do estudo pelos agentes, orquestrada no servidor (db e modelo injetados).
 * Só o dono revisa; só gasta o modelo em lição pendente (hash novo); 40 chamadas por pessoa em 24 h; o veredito
 * inválido não grava nada. `academico` é pegajoso: uma vez marcado, não desmarca.
 */
import { podeAdministrar, podeLer } from "@/lib/cartolina/access";
import type { Gen } from "@/lib/publicacao/exame";
import { validarArvore } from "./arvore";
import {
  arquivosDaLicao, derivarRevisoes, ehAcademico, hashDaLicao, prontoPraPublicar, revisarLicao,
  type Apontado, type EstadoLicao,
} from "./revisao";
import { papelNoEstudo, type ArquivoRow, type ArtefatoRow, type ConteudoDb, type EstudoRow } from "./server";
import type { NoEstudo } from "./tipos";

export const LIMITE_USO_DIA = 40;
/** sem noId, um pedido revisa no máximo isto (a sala pede uma lição por vez; o teto segura a rota no tempo dela) */
export const MAX_LICOES_POR_PEDIDO = 5;
const DIA_MS = 24 * 3_600_000;

type RevisaoRow = { estudoId: string; noId: string; hash: string; veredito: string; problemas: unknown; prova: unknown };
type CursoRow = { slug: string; versao: number; status: string };
type Obj = Record<string, unknown>;

/** o db da revisão: o da leitura pelo estudo + revisões, uso, curso e o update do estudo (o trabalho da pesquisa traz o workType) */
type TrabalhoRevisao = { id: string; userId: string; title: string | null; secoes: unknown; workType?: string | null };
export type RevisaoDb = Omit<ConteudoDb, "estudo" | "researchWork" | "studioArtifact"> & {
  estudo: ConteudoDb["estudo"] & { update(a: { where: { id: string }; data: { academico?: boolean; status?: string } }): Promise<unknown> };
  // o findMany lê os apontados de uma vez (o GET do estudo roda a cada 5 s na sala)
  studioArtifact: ConteudoDb["studioArtifact"] & { findMany(a: { where: { id: { in: string[] } } }): Promise<ArtefatoRow[]> };
  researchWork: {
    findUnique(a: { where: { id: string } }): Promise<TrabalhoRevisao | null>;
    findMany(a: { where: { id: { in: string[] } } }): Promise<TrabalhoRevisao[]>;
  };
  estudoRevisao: {
    findMany(a: { where: { estudoId: string } }): Promise<RevisaoRow[]>;
    upsert(a: { where: { estudoId_noId: { estudoId: string; noId: string } }; create: RevisaoRow; update: Omit<RevisaoRow, "estudoId" | "noId"> }): Promise<unknown>;
  };
  estudoRevisaoUso: {
    count(a: { where: { userId: string; createdAt: { gte: Date } } }): Promise<number>;
    create(a: { data: { userId: string } }): Promise<{ id: string }>;
    delete(a: { where: { id: string } }): Promise<unknown>;
  };
  cursoEstudo: { findUnique(a: { where: { estudoId: string } }): Promise<CursoRow | null> };
};

/** o modelo de verdade, registrado como `estudo-revisao` no ledger (mesmo molde do genReal da publicação) */
export const genRevisor: Gen = async <T,>(system: string, user: string, opts?: { temperature?: number; timeoutMs?: number }) => {
  const { geminiJson } = await import("@/lib/scholar/gemini");
  return geminiJson<T>(system, user, { ...opts, ctx: { agentKey: "examiner", surface: "estudo-revisao" } });
};

const arvoreDe = (e: Pick<EstudoRow, "arvore">): NoEstudo[] => { try { return validarArvore(e.arvore); } catch { return []; } };
const gravadoAcademico = (e: EstudoRow): boolean => (e as EstudoRow & { academico?: boolean }).academico === true;
const secoesDe = (x: unknown): { titulo: string; corpo: string }[] => (Array.isArray(x) ? x : []).flatMap((s) => {
  if (!s || typeof s !== "object") return [];
  const o = s as Obj;
  return typeof o.titulo === "string" || typeof o.corpo === "string"
    ? [{ titulo: typeof o.titulo === "string" ? o.titulo : "", corpo: typeof o.corpo === "string" ? o.corpo : "" }] : [];
});

/**
 * O que cada arquivo aponta, lido do Studio/pesquisa de QUEM salvou (ownerId/userId === autorId; senão fica sem
 * apontado). Uma leitura por coleção (findMany por id), não uma por arquivo.
 */
export async function apontadosDoEstudo(db: RevisaoDb, arquivos: ArquivoRow[]): Promise<Map<string, Apontado>> {
  const refs = arquivos.map((a) => ({ a, ref: (a.ref && typeof a.ref === "object" ? a.ref : {}) as Obj }));
  const idsStudio = [...new Set(refs.flatMap(({ ref }) => (typeof ref.studio === "string" && ref.studio ? [ref.studio] : [])))];
  const idsPesquisa = [...new Set(refs.flatMap(({ ref }) => (!(typeof ref.studio === "string" && ref.studio) && typeof ref.research === "string" && ref.research ? [ref.research] : [])))];
  const [artes, trabalhos] = await Promise.all([
    idsStudio.length ? db.studioArtifact.findMany({ where: { id: { in: idsStudio } } }).catch(() => []) : [],
    idsPesquisa.length ? db.researchWork.findMany({ where: { id: { in: idsPesquisa } } }).catch(() => []) : [],
  ]);
  const arte = new Map(artes.map((x) => [x.id, x])), trabalho = new Map(trabalhos.map((x) => [x.id, x]));
  const out = new Map<string, Apontado>();
  for (const { a, ref } of refs) {
    if (typeof ref.studio === "string" && ref.studio) {
      const art = arte.get(ref.studio);
      if (art && art.ownerId === a.autorId) out.set(a.id, { studio: { meta: art.meta, storageRef: art.storageRef, status: art.status, title: art.title, kind: art.kind } });
    } else if (typeof ref.research === "string" && ref.research) {
      const w = trabalho.get(ref.research);
      if (w && w.userId === a.autorId) out.set(a.id, { research: { titulo: w.title ?? "", secoes: secoesDe(w.secoes), workType: w.workType ?? null } });
    }
  }
  return out;
}

async function lerBase(db: RevisaoDb, estudo: EstudoRow) {
  const arquivos = await db.estudoArquivo.findMany({ where: { estudoId: estudo.id }, orderBy: { createdAt: "asc" } });
  const apontados = await apontadosDoEstudo(db, arquivos);
  const revisoes = await db.estudoRevisao.findMany({ where: { estudoId: estudo.id } });
  const arvore = arvoreDe(estudo);
  return { arquivos, apontados, revisoes, arvore, estados: derivarRevisoes(arvore, arquivos, revisoes, apontados) };
}

const cursoDe = async (db: RevisaoDb, estudoId: string) => {
  const c = await db.cursoEstudo.findUnique({ where: { estudoId } });
  return c ? { slug: c.slug, versao: c.versao, status: c.status } : null;
};

export type EstadoEstudo = {
  estados: Map<string, EstadoLicao>; academico: boolean; pronto: ReturnType<typeof prontoPraPublicar>;
  curso: { slug: string; versao: number; status: string } | null;
};

/** o estado da revisão do estudo pra quem pode ler (estranho = null) */
export async function estadoDoEstudo(db: RevisaoDb, estudoId: string, userId: string): Promise<EstadoEstudo | null> {
  const r = await papelNoEstudo(db, estudoId, userId);
  if (!r || !podeLer(r.papel)) return null;
  const b = await lerBase(db, r.estudo);
  const academico = gravadoAcademico(r.estudo) || ehAcademico(b.apontados);
  return { estados: b.estados, academico, pronto: prontoPraPublicar(b.estados, academico), curso: await cursoDe(db, estudoId) };
}

function achar(ns: NoEstudo[], id: string, caminho: string[] = []): { no: NoEstudo; caminho: string[] } | null {
  for (const n of ns) {
    const c = [...caminho, n.titulo];
    if (n.id === id) return { no: n, caminho: c };
    const f = achar(n.filhos, id, c);
    if (f) return f;
  }
  return null;
}

export type LicaoRevisada = { noId: string; revisao: EstadoLicao["revisao"]; falhou?: true };
export type ResultadoRevisao = { ok: true; licoes: LicaoRevisada[]; limite?: true } | { ok: false; motivo: "nao_existe" | "sem_permissao" };

/** reserva uma chamada do dia: count → create → recount (passou do teto: apaga a própria linha e nega) */
async function reservarUso(db: RevisaoDb, userId: string, agora: Date): Promise<boolean> {
  const onde = { userId, createdAt: { gte: new Date(agora.getTime() - DIA_MS) } };
  if ((await db.estudoRevisaoUso.count({ where: onde })) >= LIMITE_USO_DIA) return false;
  const linha = await db.estudoRevisaoUso.create({ data: { userId } });
  if ((await db.estudoRevisaoUso.count({ where: onde })) > LIMITE_USO_DIA) {
    await db.estudoRevisaoUso.delete({ where: { id: linha.id } }).catch(() => undefined);
    return false;
  }
  return true;
}

export async function revisarEstudo(
  db: RevisaoDb, estudoId: string, userId: string, e: { academico: boolean; noId?: string }, deps: { gen: Gen; agora?: Date },
): Promise<ResultadoRevisao> {
  const r = await papelNoEstudo(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  if (!podeAdministrar(r.papel)) return { ok: false, motivo: "sem_permissao" };
  const agora = deps.agora ?? new Date();
  const b = await lerBase(db, r.estudo);

  // acadêmico pegajoso: o gravado, o que o dono marcou e o que o TCC/artigo força; nunca volta a false
  const academico = gravadoAcademico(r.estudo) || e.academico === true || ehAcademico(b.apontados);
  if (academico && !gravadoAcademico(r.estudo)) await db.estudo.update({ where: { id: estudoId }, data: { academico: true } });

  const todas = [...b.estados.keys()];
  let alvo: string[];
  if (e.noId !== undefined) {
    const f = achar(b.arvore, e.noId);
    if (!f || f.no.tipo !== "licao") return { ok: false, motivo: "nao_existe" };
    alvo = [e.noId];
  } else alvo = todas;

  const estados = new Map(b.estados);
  const falhas = new Set<string>();
  let limite = false, chamadas = 0;
  for (const noId of alvo) {
    const atual = estados.get(noId);
    if (!atual) continue; // sem arquivo: nada a revisar (fica pendente)
    if (atual.revisao !== "pendente") continue; // já revisada com este conteúdo
    if (limite || chamadas >= MAX_LICOES_POR_PEDIDO) continue; // o resto fica pendente pro próximo pedido
    const f = achar(b.arvore, noId);
    if (!f) continue;
    if (!(await reservarUso(db, userId, agora))) { limite = true; continue; }
    chamadas++;
    const arquivos = arquivosDaLicao(f.no, b.arquivos);
    const hash = hashDaLicao(f.no, b.arquivos, b.apontados); // o hash do momento da leitura
    const v = await revisarLicao({ estudo: r.estudo.titulo, caminho: f.caminho, arquivos, apontados: b.apontados }, deps.gen);
    if (!v) { falhas.add(noId); continue; }
    const problemas = v.problemas;
    const prova = v.veredito === "aprovada" ? v.prova : [];
    await db.estudoRevisao.upsert({
      where: { estudoId_noId: { estudoId, noId } },
      create: { estudoId, noId, hash, veredito: v.veredito, problemas, prova },
      update: { hash, veredito: v.veredito, problemas, prova },
    });
    estados.set(noId, v.veredito === "aprovada" ? { revisao: "agentes" } : { revisao: "ajustar", problemas });
  }

  const curso = await cursoDe(db, estudoId);
  if (curso?.status !== "publicado") {
    const todasOk = estados.size > 0 && [...estados.values()].every((s) => s.revisao === "agentes");
    await db.estudo.update({ where: { id: estudoId }, data: { status: todasOk ? (academico ? "aguardando_professor" : "revisado") : "em_revisao" } });
  }

  const licoes: LicaoRevisada[] = alvo.map((noId) => {
    const s = estados.get(noId);
    const item: LicaoRevisada = { noId, revisao: s?.revisao ?? "pendente" };
    if (falhas.has(noId)) item.falhou = true;
    return item;
  });
  return limite ? { ok: true, licoes, limite: true } : { ok: true, licoes };
}
