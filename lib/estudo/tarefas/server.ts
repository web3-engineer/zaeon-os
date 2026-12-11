/**
 * lib/estudo/tarefas/server — o repositório das TAREFAS do projeto final do estudo do grupo (fatia 3; db injetado).
 * As tarefas nascem de `Estudo.mapa.tarefas` (o gerador da fatia 2) na 1ª leitura, uma linha por posição
 * (`@@unique([estudoId, indice])`: duas leituras juntas não duplicam). Toda troca de estado é um updateMany
 * CONDICIONAL no estado esperado: dois cliques ao mesmo tempo, só um vence.
 * Pontos: EstudoPonto (idempotente) + AURA (`grant`, só com a economia AURA ligada).
 */
import { podeEscrever, type Papel } from "@/lib/cartolina/access";
import type { EstudoDb, EstudoRow } from "@/lib/estudo/server";
import { papelNoEstudo } from "@/lib/estudo/server";
import { ENTREGA_FINAL, type TarefaGerada } from "@/lib/estudo/gerador/esqueleto";
import { numeroMongo } from "@/lib/estudo/gerador/licao";
import { LIMITE_PEGAS, lerVeredito, podePegar, pontosDaTarefa, PONTOS_POR_PESO, PONTOS_PROJETO, type EstadoTarefa, type Prova, type Veredito } from "./regras";

export type TarefaRow = {
  id: string; estudoId: string; indice: number; titulo: string; descricao: string; criterio: string; tipoProva: string; peso: number;
  parte: string | null; final: boolean; estado: string; donoId: string | null; pegaEm: Date | null; ultimaAtividadeEm: Date | null;
  prova: unknown; veredito: unknown; perdas: number; createdAt: Date; updatedAt: Date;
};
type Obj = Record<string, unknown>;

export type TarefasDb = {
  estudo: {
    findUnique(a: { where: { id: string } }): Promise<EstudoRow | null>;
    updateMany(a: { where: Obj; data: Obj }): Promise<{ count: number }>;
  };
  estudoMembro: { findUnique(a: { where: { estudoId_userId: { estudoId: string; userId: string } } }): Promise<{ papel: string } | null> };
  estudoTarefa: {
    findMany(a: { where: Obj; orderBy?: Obj }): Promise<TarefaRow[]>;
    findFirst(a: { where: Obj }): Promise<TarefaRow | null>;
    create(a: { data: Obj }): Promise<TarefaRow>;
    updateMany(a: { where: Obj; data: Obj }): Promise<{ count: number }>;
    count(a: { where: Obj }): Promise<number>;
  };
  estudoPonto: {
    create(a: { data: { estudoId: string; userId: string; fonte: string; refId: string; pontos: number; motivo: string } }): Promise<unknown>;
    findMany(a: { where: { estudoId: string } }): Promise<{ userId: string; pontos: number; fonte: string }[]>;
  };
  user: { findMany(a: { where: { id: { in: string[] } }; select: { id: true; name: true } }): Promise<{ id: string; name: string | null }[]> };
};

export type Grant = (input: { userId: string; source: "estudo_entrega" | "estudo_projeto"; refId: string; amount: number; reason: string }) => Promise<unknown>;

/** a AURA de verdade: só com a economia ligada (import tardio: o teste injeta a dele) */
export const grantReal: Grant = async (input) => {
  const { auraEnabled } = await import("@/lib/aura/rules");
  if (!auraEnabled()) return;
  const [{ grantAura }, { prisma }] = await Promise.all([import("@/lib/aura/ledger"), import("@/src/lib/prisma")]);
  await grantAura(prisma as never, input);
};

export type Falha = "nao_existe" | "sem_permissao" | "ocupada" | "limite" | "conflito" | "final";
export type Resultado = { ok: true; tarefa: TarefaRow } | { ok: false; motivo: Falha };

const ehP2002 = (e: unknown) => (e as { code?: string })?.code === "P2002";
const txt = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
/** campo que o documento pode nem ter (Mongo): null OU ausente */
const vazio = (campo: string) => ({ OR: [{ [campo]: null }, { [campo]: { isSet: false } }] });

const ehColetivo = (e: EstudoRow) => e.coletivo === true;

/** as tarefas do esqueleto (Estudo.mapa.tarefas) que ainda não viraram linha; P2002 = outra leitura criou junto */
export async function garantirTarefas(db: TarefasDb, estudo: EstudoRow): Promise<TarefaRow[]> {
  const existentes = await db.estudoTarefa.findMany({ where: { estudoId: estudo.id }, orderBy: { indice: "asc" } });
  const geradas = ((estudo.mapa as { tarefas?: unknown } | null)?.tarefas);
  const lista = (Array.isArray(geradas) ? geradas : []) as Partial<TarefaGerada>[];
  const tem = new Set(existentes.map((t) => t.indice));
  let criou = false;
  for (let i = 0; i < lista.length; i++) {
    if (tem.has(i)) continue;
    const g = lista[i] ?? {};
    const titulo = txt(g.titulo, 120);
    if (!titulo) continue;
    try {
      await db.estudoTarefa.create({ data: {
        estudoId: estudo.id, indice: i, titulo, descricao: txt(g.descricao, 400), criterio: txt(g.criterio, 400),
        tipoProva: txt(g.tipoProva, 30) || "texto", peso: pontosDaTarefa(Number(g.peso)) / PONTOS_POR_PESO,
        parte: txt(g.parte, 120) || null, final: titulo.toLowerCase() === ENTREGA_FINAL.toLowerCase(), estado: "aberta",
      } });
      criou = true;
    } catch (e) { if (!ehP2002(e)) throw e; criou = true; }
  }
  return criou ? db.estudoTarefa.findMany({ where: { estudoId: estudo.id }, orderBy: { indice: "asc" } }) : existentes;
}

/** o estudo do grupo com o papel de quem pede (null = sem papel, não existe ou não é estudo do grupo) */
async function estudoDoGrupo(db: TarefasDb, estudoId: string, userId: string): Promise<{ estudo: EstudoRow; papel: Papel } | null> {
  const r = await papelNoEstudo(db as unknown as EstudoDb, estudoId, userId);
  return r && ehColetivo(r.estudo) ? r : null;
}

export async function listarTarefas(db: TarefasDb, estudoId: string, userId: string): Promise<{ tarefas: TarefaRow[]; papel: Papel; concluidoEm: Date | null } | null> {
  const r = await estudoDoGrupo(db, estudoId, userId);
  if (!r) return null;
  const tarefas = await garantirTarefas(db, r.estudo);
  return { tarefas, papel: r.papel, concluidoEm: (r.estudo as { concluidoEm?: Date | null }).concluidoEm ?? null };
}

async function lerTarefa(db: TarefasDb, estudoId: string, tarefaId: string) {
  return /^[a-f0-9]{24}$/i.test(tarefaId) ? db.estudoTarefa.findFirst({ where: { id: tarefaId, estudoId } }) : null;
}
const depois = async (db: TarefasDb, estudoId: string, id: string): Promise<Resultado> => {
  const t = await lerTarefa(db, estudoId, id);
  return t ? { ok: true, tarefa: t } : { ok: false, motivo: "nao_existe" };
};

const EM_ANDAMENTO = ["pega", "entregue", "aguardando"];

export async function pegarTarefa(db: TarefasDb, estudoId: string, tarefaId: string, userId: string, agora = new Date()): Promise<Resultado> {
  const r = await estudoDoGrupo(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  const t = await lerTarefa(db, estudoId, tarefaId);
  if (!t) return { ok: false, motivo: "nao_existe" };
  const contar = () => db.estudoTarefa.count({ where: { estudoId, donoId: userId, final: false, estado: { in: EM_ANDAMENTO } } });
  const pode = podePegar(t, await contar(), r.papel);
  if (pode !== "ok") return { ok: false, motivo: pode };
  const u = await db.estudoTarefa.updateMany({ where: { id: t.id, estudoId, estado: "aberta" }, data: { estado: "pega", donoId: userId, pegaEm: agora, ultimaAtividadeEm: agora, veredito: null } });
  if (!u.count) return { ok: false, motivo: "ocupada" };
  // dois "pegar" juntos em tarefas diferentes passam pela contagem de antes: confere de novo e, se passou do limite,
  // devolve só as que ficaram além das 2 primeiras (ordem fixa: pegaEm, depois id — os dois pedidos concordam)
  const minhas = (await db.estudoTarefa.findMany({ where: { estudoId, donoId: userId, final: false, estado: { in: EM_ANDAMENTO } } }))
    .sort((x, y) => (new Date(x.pegaEm ?? 0).getTime() - new Date(y.pegaEm ?? 0).getTime()) || (x.id < y.id ? -1 : 1));
  if (minhas.findIndex((m) => m.id === t.id) >= LIMITE_PEGAS) {
    await db.estudoTarefa.updateMany({ where: { id: t.id, estudoId, donoId: userId, estado: "pega" }, data: { estado: "aberta", donoId: null, pegaEm: null } });
    return { ok: false, motivo: "limite" };
  }
  return depois(db, estudoId, t.id);
}

export async function largarTarefa(db: TarefasDb, estudoId: string, tarefaId: string, userId: string): Promise<Resultado> {
  const r = await estudoDoGrupo(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  const t = await lerTarefa(db, estudoId, tarefaId);
  if (!t) return { ok: false, motivo: "nao_existe" };
  if (t.donoId !== userId) return { ok: false, motivo: "sem_permissao" };
  const u = await db.estudoTarefa.updateMany({ where: { id: t.id, estudoId, donoId: userId, estado: "pega" }, data: { estado: "aberta", donoId: null, pegaEm: null, veredito: null, prova: null } });
  if (!u.count) return { ok: false, motivo: "conflito" };
  return depois(db, estudoId, t.id);
}

/**
 * entregar = anexar a prova; vai pro Fiscal (o veredito anterior sai). A Entrega final não se pega: qualquer
 * editor/dono a entrega direto enquanto ela está aberta (recusada, ela volta a ficar aberta pra qualquer um).
 */
export async function entregarTarefa(db: TarefasDb, estudoId: string, tarefaId: string, userId: string, prova: Prova, agora = new Date()): Promise<Resultado> {
  const r = await estudoDoGrupo(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  if (!podeEscrever(r.papel)) return { ok: false, motivo: "sem_permissao" };
  const t = await lerTarefa(db, estudoId, tarefaId);
  if (!t) return { ok: false, motivo: "nao_existe" };
  if (!t.final && t.donoId !== userId) return { ok: false, motivo: "sem_permissao" };
  const where = t.final ? { id: t.id, estudoId, estado: "aberta" } : { id: t.id, estudoId, donoId: userId, estado: "pega" };
  const data = { estado: "entregue", prova, veredito: null, ultimaAtividadeEm: agora, donoId: userId, ...(t.final ? { pegaEm: agora } : {}) };
  const u = await db.estudoTarefa.updateMany({ where, data });
  if (!u.count) return { ok: false, motivo: "conflito" };
  return depois(db, estudoId, t.id);
}

/**
 * grava o veredito na tarefa EXATAMENTE como ela foi lida (compare-and-swap: mesmo estado, mesma pessoa, mesma
 * entrega — `ultimaAtividadeEm` muda a cada entrega): um veredito atrasado nunca cai numa entrega mais nova nem paga
 * a pessoa errada; repetir não muda nada. Recusada volta pra "pega" (a Entrega final volta a ficar aberta).
 * Provada: os pagamentos (`pagarProvada`). true = este veredito foi o que valeu.
 */
export async function aplicarVeredito(db: TarefasDb, t: TarefaRow, v: Veredito, deps: { grant?: Grant; agora?: Date } = {}): Promise<boolean> {
  if (t.estado !== "entregue" && t.estado !== "aguardando") return false;
  const agora = deps.agora ?? new Date();
  const recusaFinal = v.decisao === "recusada" && t.final;
  const novo: EstadoTarefa = v.decisao === "provada" ? "provada" : v.decisao === "recusada" ? (t.final ? "aberta" : "pega") : "aguardando";
  const u = await db.estudoTarefa.updateMany({
    where: { id: t.id, estudoId: t.estudoId, estado: t.estado, donoId: t.donoId, ultimaAtividadeEm: t.ultimaAtividadeEm },
    data: { estado: novo, veredito: v, ultimaAtividadeEm: agora, ...(recusaFinal ? { donoId: null, pegaEm: null } : {}) },
  });
  if (!u.count) return false;
  if (v.decisao === "provada") await pagarProvada(db, { ...t, estado: "provada" }, { ...deps, agora });
  // Conselho (C6): tarefa provada pode abrir o próximo nível da árvore — flag desligada = não faz nada
  if (v.decisao === "provada") void import("@/lib/conselho/gatilhos").then((m) => m.conferirGatilhos(t.estudoId)).catch(() => undefined);
  return true;
}

/**
 * os pagamentos de uma tarefa PROVADA — idempotentes (EstudoPonto único, AURA única por refId), então podem rodar de
 * novo à vontade: o job que caiu no meio repete e completa. Uma falha de banco no meio LANÇA (depois de tentar todos),
 * pra a fila tentar de novo. A Entrega final conclui o estudo; com o estudo concluído, toda pessoa com tarefa provada
 * recebe o projeto (inclusive quem provou depois da final).
 */
export async function pagarProvada(db: TarefasDb, t: TarefaRow, deps: { grant?: Grant; agora?: Date } = {}): Promise<void> {
  if (t.estado !== "provada" || !t.donoId) return;
  const grant = deps.grant ?? grantReal;
  const estudo = await db.estudo.findUnique({ where: { id: t.estudoId } });
  const titulo = estudo?.titulo ?? "Estudo";
  const pontos = pontosDaTarefa(t.peso);
  const falhas: unknown[] = [];
  const tentar = async (f: () => Promise<unknown>) => { try { await f(); } catch (e) { falhas.push(e); } };
  await tentar(() => ponto(db, { estudoId: t.estudoId, userId: t.donoId!, fonte: "tarefa", refId: t.id, pontos, motivo: `Tarefa provada: ${t.titulo}` }));
  await semFalhar(() => grant({ userId: t.donoId!, source: "estudo_entrega", refId: `${t.estudoId}:${t.id}`, amount: pontos, reason: `${titulo} — ${t.titulo}` }));

  let concluido = Boolean((estudo as { concluidoEm?: Date | null } | null)?.concluidoEm);
  if (t.final) {
    await tentar(() => db.estudo.updateMany({ where: { id: t.estudoId, ...vazio("concluidoEm") }, data: { concluidoEm: deps.agora ?? new Date() } }));
    concluido = true;
  }
  if (concluido) {
    const provadas = await db.estudoTarefa.findMany({ where: { estudoId: t.estudoId, estado: "provada" } });
    const pessoas = [...new Set(provadas.map((p) => p.donoId).filter((x): x is string => Boolean(x)))];
    for (const userId of pessoas) {
      await tentar(() => ponto(db, { estudoId: t.estudoId, userId, fonte: "projeto", refId: t.estudoId, pontos: PONTOS_PROJETO, motivo: `Projeto concluído: ${titulo}` }));
      await semFalhar(() => grant({ userId, source: "estudo_projeto", refId: t.estudoId, amount: PONTOS_PROJETO, reason: `Projeto do grupo concluído: ${titulo}` }));
    }
  }
  if (falhas.length) throw falhas[0];
}

/** a AURA é extra: falhar nela nunca desfaz o veredito nem os pontos do estudo */
async function semFalhar(f: () => unknown): Promise<void> {
  try { await f(); } catch (e) { console.warn("[estudo-tarefas] AURA não concedida:", (e as Error)?.message); }
}

async function ponto(db: TarefasDb, p: { estudoId: string; userId: string; fonte: string; refId: string; pontos: number; motivo: string }) {
  try { await db.estudoPonto.create({ data: p }); } catch (e) { if (!ehP2002(e)) throw e; }
}

/**
 * o dono do estudo decide o que o Fiscal mandou pra ele ("aguardando") — só o Fiscal decide o resto (desenho §11).
 * Nunca a própria entrega: quem entregou não aprova a si mesmo.
 */
export async function julgarPeloDono(db: TarefasDb, estudoId: string, tarefaId: string, userId: string, decisao: "provada" | "recusada", motivo: string, deps: { grant?: Grant; agora?: Date } = {}): Promise<Resultado> {
  const r = await estudoDoGrupo(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  if (r.papel !== "dono") return { ok: false, motivo: "sem_permissao" };
  const t = await lerTarefa(db, estudoId, tarefaId);
  if (!t) return { ok: false, motivo: "nao_existe" };
  if (t.donoId === userId) return { ok: false, motivo: "sem_permissao" };
  if (t.estado !== "aguardando") return { ok: false, motivo: "conflito" };
  const m = txt(motivo, 400) || (decisao === "provada" ? "Aprovada pelo dono do estudo." : "Recusada pelo dono do estudo.");
  const ok = await aplicarVeredito(db, t, { decisao, motivo: m, por: "dono", em: (deps.agora ?? new Date()).getTime() }, deps);
  if (!ok) return { ok: false, motivo: "conflito" };
  return depois(db, estudoId, t.id);
}

/** entregue há mais que isto sem veredito = o job se perdeu (deploy no meio do inline): manda de novo pro Fiscal */
export const PARADA_NO_FISCAL_MS = 10 * 60_000;
export function paradasNoFiscal(tarefas: TarefaRow[], agora: number = Date.now()): { id: string; entregaEm: number }[] {
  return tarefas
    .filter((t) => t.estado === "entregue" && t.ultimaAtividadeEm && agora - new Date(t.ultimaAtividadeEm).getTime() > PARADA_NO_FISCAL_MS)
    .map((t) => ({ id: t.id, entregaEm: numeroMongo((t.prova as { em?: unknown } | null)?.em) }))
    .filter((x) => Number.isFinite(x.entregaEm));
}

export type LinhaPlacar = { userId: string; nome?: string; pontos: number; provadas: number; emAndamento: number };

/** o placar do estudo: quem tem ponto ou tarefa, mais pontos primeiro (empate: mais tarefas provadas) */
export async function placar(db: TarefasDb, estudoId: string, userId: string): Promise<{ placar: LinhaPlacar[]; concluidoEm: Date | null } | null> {
  const r = await estudoDoGrupo(db, estudoId, userId);
  if (!r) return null;
  const [pontos, tarefas] = await Promise.all([
    db.estudoPonto.findMany({ where: { estudoId } }),
    db.estudoTarefa.findMany({ where: { estudoId } }),
  ]);
  const linhas = new Map<string, LinhaPlacar>();
  const linha = (id: string) => linhas.get(id) ?? (linhas.set(id, { userId: id, pontos: 0, provadas: 0, emAndamento: 0 }), linhas.get(id)!);
  for (const p of pontos) linha(p.userId).pontos += p.pontos;
  for (const t of tarefas) {
    if (!t.donoId) continue;
    if (t.estado === "provada") linha(t.donoId).provadas++;
    else if (t.estado !== "aberta") linha(t.donoId).emAndamento++;
  }
  const ids = [...linhas.keys()];
  if (ids.length) {
    const nomes = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
    for (const u of nomes) { const n = (u.name ?? "").trim().split(/\s+/)[0]; if (n) linha(u.id).nome = n; }
  }
  return {
    placar: [...linhas.values()].sort((a, b) => b.pontos - a.pontos || b.provadas - a.provadas),
    concluidoEm: (r.estudo as { concluidoEm?: Date | null }).concluidoEm ?? null,
  };
}

/** o que o painel e o mapa recebem de cada tarefa (sem a prova de quem não é do estudo — só membros chegam aqui) */
export type TarefaPublica = {
  id: string; indice: number; titulo: string; descricao: string; criterio: string; tipoProva: string; peso: number;
  parte?: string; final: boolean; estado: EstadoTarefa; donoId?: string; recusada: boolean; veredito?: Veredito; prova?: Prova;
};
export function tarefaPublica(t: TarefaRow): TarefaPublica {
  const v = lerVeredito(t.veredito);
  return {
    id: t.id, indice: t.indice, titulo: t.titulo, descricao: t.descricao, criterio: t.criterio, tipoProva: t.tipoProva, peso: t.peso,
    ...(t.parte ? { parte: t.parte } : {}), final: t.final, estado: t.estado as EstadoTarefa,
    ...(t.donoId ? { donoId: t.donoId } : {}), recusada: t.estado === "pega" && v?.decisao === "recusada",
    ...(v ? { veredito: v } : {}), ...(t.prova ? { prova: t.prova as Prova } : {}),
  };
}

