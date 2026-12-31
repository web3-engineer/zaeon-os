/**
 * lib/obras/server.ts — o lado do servidor: a chave, o banco e as duas operações que o resto da Zaeon chama.
 *
 *   registrarApoios(userId, apoios)  — grava obras e ligações. Best-effort: nunca derruba quem chamou.
 *   grafoDaPessoa(userId)            — memórias (gavetas do L3) + ligações + obras → o grafo de neurônios.
 *
 * Ligada por padrão. MEMORIA_OBRAS=0 desliga: registrarApoios não faz nada e as rotas respondem 404.
 * Coleções (driver `mongodb`, mesma DATABASE_URL do Prisma e da memória L3): obras, memoria_obras, estante_itens.
 */
import type { Apoio } from "./apanhar";
import { chaveDaMemoria } from "./apanhar";
import { montarGrafo, type GrafoDaMemoria, type Memoria } from "./grafo";
import { criarStore, type Colecao, type StoreDeObras } from "./store";

type Env = Record<string, string | undefined>;
/** Ligada por padrão (decisão do dono, 31/12/2026: nada sobe desligado). MEMORIA_OBRAS=0 desliga numa emergência. */
export const memoriaObrasOn = (env: Env = process.env): boolean => env.MEMORIA_OBRAS !== "0";

type Doc = Record<string, any>;
const ID = /^[a-f0-9]{24}$/i;

/** Uma coleção do driver `mongodb` no contrato de lib/obras/store. `_id` string ↔ ObjectId. */
export function colecaoMongo(col: any, ObjectIdCtor: any): Colecao {
  const oid = (v: unknown) => (typeof v === "string" && ID.test(v) ? new ObjectIdCtor(v) : v);
  const filtro = (f: Doc): Doc => {
    if (f._id === undefined) return f;
    const id = f._id;
    return { ...f, _id: id && typeof id === "object" && Array.isArray(id.$in) ? { $in: id.$in.map(oid) } : oid(id) };
  };
  return {
    async findOne(f) { return col.findOne(filtro(f)); },
    async find(f, o) {
      let c = col.find(filtro(f));
      if (o?.ordem) c = c.sort(o.ordem);
      return c.limit(o?.limite ?? 1000).toArray();
    },
    async insertOne(doc) { const r = await col.insertOne(doc); return { id: String(r.insertedId) }; },
    async updateOne(f, m, o) { await col.updateOne(filtro(f), m, { upsert: Boolean(o?.upsert) }); },
    async deleteMany(f) { return (await col.deleteMany(filtro(f))).deletedCount ?? 0; },
  };
}

type Ligado = { store: StoreDeObras; gavetas: any };
const g = globalThis as unknown as { __zaeonObras?: Promise<Ligado> | null; __zaeonObrasTeste?: Ligado | null; __zaeonObrasFalhouEm?: number };
export const PAUSA_APOS_FALHA_MS = 60_000;

/** Só para testes: troca o banco por um de memória. */
export function __setObrasParaTeste(l: Ligado | null): void { g.__zaeonObrasTeste = l; g.__zaeonObras = null; }

async function ligar(env: Env): Promise<Ligado> {
  const { MongoClient, ObjectId } = await import("mongodb");
  const client = new MongoClient(env.DATABASE_URL!, { maxPoolSize: 5, serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const db = client.db();
  const obras = db.collection("obras"), ligacoes = db.collection("memoria_obras"), estante = db.collection("estante_itens");
  // índices: a chave da obra é única; ligação e estante, uma por pessoa+obra(+alvo). Falha aqui não impede o uso.
  await Promise.all([
    obras.createIndex({ chave: 1 }, { unique: true }),
    ligacoes.createIndex({ userId: 1, obraId: 1, "alvo.tipo": 1, "alvo.id": 1 }, { unique: true }),
    ligacoes.createIndex({ userId: 1, em: -1 }),
    estante.createIndex({ userId: 1, obraId: 1 }, { unique: true }),
  ]).catch(() => undefined);
  return {
    store: criarStore({ obras: colecaoMongo(obras, ObjectId), ligacoes: colecaoMongo(ligacoes, ObjectId), estante: colecaoMongo(estante, ObjectId) }),
    gavetas: { col: db.collection("memory_drawers"), ObjectId },
  };
}

/** O banco das obras (uma conexão por processo). Lança se a chave está desligada ou o banco não responde. */
export async function obrasDb(env: Env = process.env): Promise<Ligado> {
  if (g.__zaeonObrasTeste) return g.__zaeonObrasTeste;
  if (!memoriaObrasOn(env) || !env.DATABASE_URL) throw new Error("memoria_obras_desligada");
  // banco fora do ar: não tenta de novo a cada pedido (cada tentativa espera 5 s), só depois da pausa
  if (g.__zaeonObrasFalhouEm && Date.now() - g.__zaeonObrasFalhouEm < PAUSA_APOS_FALHA_MS) throw new Error("memoria_obras_sem_banco");
  g.__zaeonObras ??= ligar(env).then((l) => { g.__zaeonObrasFalhouEm = 0; return l; }, (e) => { g.__zaeonObras = null; g.__zaeonObrasFalhouEm = Date.now(); throw e; });
  return g.__zaeonObras;
}

export const MAX_APOIOS_POR_VEZ = 40;

/**
 * Grava os apoios de uma pessoa. Devolve quantos entraram. NUNCA lança: a memória ligada a obras é um acréscimo, e uma
 * falha aqui não pode custar a resposta do chat nem a lição do estudo.
 */
export async function registrarApoios(userId: string, apoios: Apoio[], env: Env = process.env): Promise<number> {
  if (!userId || !apoios.length) return 0;
  if (!g.__zaeonObrasTeste && !memoriaObrasOn(env)) return 0;
  try {
    const { store } = await obrasDb(env);
    let n = 0;
    for (const a of apoios.slice(0, MAX_APOIOS_POR_VEZ)) {
      const obra = await store.guardarObra(a.obra);
      if (!obra.id) continue;
      await store.ligar({ userId, obraId: obra.id, alvo: a.alvo, afirmacao: a.afirmacao, trecho: a.trecho, localizador: a.localizador, estado: a.estado, origem: a.origem, escopo: a.escopo });
      n += 1;
    }
    return n;
  } catch { return 0; }
}

export const MAX_GAVETAS_NO_GRAFO = 1200;

/** Uma gaveta do L3 como memória do grafo. O id é a chave do TEXTO (é por ela que as ligações acham a gaveta). */
export function memoriaDaGaveta(d: Doc, nomes: Map<string, string> = new Map()): Memoria | null {
  const texto = typeof d.text === "string" ? d.text.trim() : "";
  if (!texto) return null;
  const assunto = String(d.room || "geral");
  const acessos = Number(d.accessCount) || 0, importancia = Number(d.importance) || 0;
  return {
    id: chaveDaMemoria(texto), tipo: "gaveta", texto, assunto, assuntoNome: nomes.get(assunto) ?? (assunto === "geral" ? "Conversas" : undefined),
    em: d.at instanceof Date ? d.at.toISOString() : typeof d.at === "string" ? d.at : undefined,
    peso: Math.min(1, 0.3 + Math.min(acessos, 10) * 0.04 + Math.min(importancia, 5) * 0.06),
    substituidaPor: d.supersededBy ? String(d.supersededBy) : undefined,
  };
}

/**
 * O grafo da pessoa. As gavetas vêm da coleção do L3 (só as dela, as mais recentes); as ligações que apontam para
 * afirmações do Conselho ou frases de lição entram como memórias próprias (elas não têm gaveta).
 */
export async function grafoDaPessoa(userId: string, opcoes: { nomes?: Map<string, string> } = {}, env: Env = process.env): Promise<GrafoDaMemoria> {
  const { store, gavetas } = await obrasDb(env);
  const filtro = { userId: ID.test(userId) && gavetas.ObjectId ? new gavetas.ObjectId(userId) : userId, invalidatedAt: null };
  const [docs, ligacoes]: [Doc[], Awaited<ReturnType<StoreDeObras["ligacoesDaPessoa"]>>] = await Promise.all([
    gavetas.col ? gavetas.col.find(filtro, { projection: { embedding: 0, embeddingLocal: 0 } }).sort({ at: -1 }).limit(MAX_GAVETAS_NO_GRAFO).toArray() : Promise.resolve(((gavetas.docs ?? []) as Doc[]).filter((d) => !d.invalidatedAt && (d.userId === undefined || String(d.userId) === userId))),
    store.ligacoesDaPessoa(userId),
  ]);
  const nomes = opcoes.nomes ?? new Map<string, string>();
  const memorias: Memoria[] = docs.flatMap((d) => { const m = memoriaDaGaveta(d, nomes); return m ? [m] : []; });
  const tem = new Set(memorias.map((m) => m.id));
  for (const l of ligacoes) {
    if (tem.has(l.alvo.id)) continue;
    tem.add(l.alvo.id);
    const assunto = l.escopo || l.alvo.escopo || "geral";
    memorias.push({ id: l.alvo.id, tipo: l.alvo.tipo, texto: l.afirmacao, assunto, assuntoNome: nomes.get(assunto), em: l.em, peso: l.estado === "conferida" ? 0.7 : 0.45 });
  }
  const obras = await store.lerObras([...new Set(ligacoes.map((l) => l.obraId))]);
  return montarGrafo(memorias, ligacoes, obras);
}

/**
 * ESQUECER uma memória da pessoa. A gaveta do L3 não é apagada: é aposentada (`invalidatedAt`), o mesmo campo que o
 * próprio L3 usa, e assim ela sai do recall do agente e do grafo. As ligações dela com obras saem junto.
 * O id é a chave do TEXTO (chaveDaMemoria): as gavetas com aquele texto, só as desta pessoa, são as aposentadas.
 */
export async function esquecerMemoria(userId: string, memoriaId: string, env: Env = process.env): Promise<{ gavetas: number; ligacoes: number }> {
  const { store, gavetas } = await obrasDb(env);
  let n = 0;
  if (gavetas.col) {
    const dono = ID.test(userId) && gavetas.ObjectId ? new gavetas.ObjectId(userId) : userId;
    const docs: Doc[] = await gavetas.col.find({ userId: dono, invalidatedAt: null }, { projection: { text: 1 } }).sort({ at: -1 }).limit(MAX_GAVETAS_NO_GRAFO).toArray();
    const ids = docs.filter((d) => typeof d.text === "string" && chaveDaMemoria(d.text.trim()) === memoriaId).map((d) => d._id);
    if (ids.length) n = (await gavetas.col.updateMany({ _id: { $in: ids }, userId: dono }, { $set: { invalidatedAt: new Date() } })).modifiedCount ?? ids.length;
  } else {
    for (const d of (gavetas.docs ?? []) as Doc[]) {
      if (String(d.userId) === userId && !d.invalidatedAt && typeof d.text === "string" && chaveDaMemoria(d.text.trim()) === memoriaId) { d.invalidatedAt = new Date(); n += 1; }
    }
  }
  return { gavetas: n, ligacoes: await store.desligar(userId, memoriaId) };
}

export type ResultadoCorrigir = { ok: true; id: string; ligacoes: number } | { motivo: "nao_e_conversa" | "memoria_desligada" | "vazio" | "igual" };
/**
 * CORRIGIR uma memória da pessoa. A memória do agente é literal, então corrigir é trocar: a gaveta antiga é
 * aposentada (fica como superada, fora do recall), a nova entra com o texto corrigido pelo caminho normal de gravação
 * (filtro de segredos, vetor) e as ligações com obras passam para a nova. Só memórias de conversa: frase de lição e
 * afirmação do Conselho são do estudo, e se corrigem lá. Sem a memória do agente ligada, não mexe em nada.
 */
export async function corrigirMemoria(userId: string, memoriaId: string, texto: string, deps: { memoria?: { write(d: unknown[]): Promise<void> }; ligada?: boolean } = {}, env: Env = process.env): Promise<ResultadoCorrigir> {
  const novo = texto.replace(/\s+/g, " ").trim().slice(0, 4000);
  if (novo.length < 40) return { motivo: "vazio" };
  const novoId = chaveDaMemoria(novo);
  if (novoId === memoriaId) return { motivo: "igual" };
  const { store, gavetas } = await obrasDb(env);
  const dono = ID.test(userId) && gavetas.ObjectId ? new gavetas.ObjectId(userId) : userId;
  const docs: Doc[] = gavetas.col
    ? await gavetas.col.find({ userId: dono, invalidatedAt: null }, { projection: { embedding: 0, embeddingLocal: 0 } }).sort({ at: -1 }).limit(MAX_GAVETAS_NO_GRAFO).toArray()
    : ((gavetas.docs ?? []) as Doc[]).filter((d) => String(d.userId) === userId && !d.invalidatedAt);
  const antigas = docs.filter((d) => typeof d.text === "string" && chaveDaMemoria(d.text.trim()) === memoriaId);
  if (!antigas.length) return { motivo: "nao_e_conversa" };
  const prov = await import("@/lib/agent/memory-provider");
  if (!(deps.ligada ?? prov.isMemoryConfigured())) return { motivo: "memoria_desligada" };
  const a = antigas[0];
  // primeiro aposenta a antiga (senão a curadoria acha a nova "repetida" e não grava), depois grava a nova
  await esquecerSoGavetas(gavetas, dono, userId, memoriaId);
  await (deps.memoria ?? prov.getMemory()).write([{ userId, wing: { kind: a.wingKind ?? "usuario", label: a.wingLabel ?? "geral" }, room: a.room ?? "geral", kind: "nota", text: novo, sourceRef: a.sourceRef ?? undefined, meta: { ...(a.meta ?? {}), corrigidaDe: memoriaId }, importance: a.importance }]);
  return { ok: true, id: novoId, ligacoes: await store.remarcar(userId, memoriaId, novoId, novo) };
}
async function esquecerSoGavetas(gavetas: any, dono: unknown, userId: string, memoriaId: string): Promise<void> {
  if (gavetas.col) {
    const docs: Doc[] = await gavetas.col.find({ userId: dono, invalidatedAt: null }, { projection: { text: 1 } }).sort({ at: -1 }).limit(MAX_GAVETAS_NO_GRAFO).toArray();
    const ids = docs.filter((d) => typeof d.text === "string" && chaveDaMemoria(d.text.trim()) === memoriaId).map((d) => d._id);
    if (ids.length) await gavetas.col.updateMany({ _id: { $in: ids }, userId: dono }, { $set: { invalidatedAt: new Date() } });
  } else for (const d of (gavetas.docs ?? []) as Doc[]) if (String(d.userId) === userId && !d.invalidatedAt && typeof d.text === "string" && chaveDaMemoria(d.text.trim()) === memoriaId) d.invalidatedAt = new Date();
}

/**
 * DESTILAR: propõe crenças a partir das memórias de conversa da pessoa. Não grava nada: devolve as propostas, e a
 * pessoa aprova uma a uma (aplicarCrenca). O modelo só escreve a frase; quem escolhe o que juntar é o agrupamento.
 */
export async function proporCrencas(userId: string, deps: { gerar?: (sistema: string, pedido: string) => Promise<unknown> } = {}, env: Env = process.env): Promise<import("./destilar").Proposta[]> {
  const { gruposParaDestilar, lerCrenca, pedidoDeDestilar, SISTEMA_DESTILAR } = await import("./destilar");
  const grupos = gruposParaDestilar(await grafoDaPessoa(userId, {}, env));
  if (!grupos.length) return [];
  const gerar = deps.gerar ?? (async (sistema: string, pedido: string) => (await import("@/lib/scholar/llm")).llmJson<unknown>(sistema, pedido, { temperature: 0.1, timeoutMs: 45_000, ctx: { agentKey: "aura", surface: "memoria", userId, phase: "destilar" } as never }));
  const saidas = await Promise.all(grupos.map((g) => gerar(SISTEMA_DESTILAR, pedidoDeDestilar(g)).then((r) => lerCrenca(r, g)).catch(() => null)));
  return grupos.flatMap((g, i) => (saidas[i] ? [{ crenca: saidas[i]!, assunto: g.assunto, memorias: g.memorias, provas: g.provas }] : []));
}
/**
 * A pessoa APROVOU uma crença: a primeira memória do grupo é corrigida para a crença (leva as ligações com obras) e
 * as outras são aposentadas, com as ligações delas passadas para a crença. Só memórias de conversa desta pessoa.
 */
export async function aplicarCrenca(userId: string, crenca: string, memoriaIds: string[], deps: Parameters<typeof corrigirMemoria>[3] = {}, env: Env = process.env): Promise<ResultadoCorrigir & { juntadas?: number }> {
  const ids = [...new Set(memoriaIds)].slice(0, 8);
  if (ids.length < 2) return { motivo: "vazio" };
  const r = await corrigirMemoria(userId, ids[0], crenca, deps, env);
  if ("motivo" in r) return r;
  const { store } = await obrasDb(env);
  let juntadas = 0, ligacoes = r.ligacoes;
  for (const id of ids.slice(1)) {
    if (id === r.id) continue;
    ligacoes += await store.remarcar(userId, id, r.id);
    juntadas += (await esquecerMemoria(userId, id, env)).gavetas;
  }
  return { ...r, ligacoes, juntadas };
}
