/**
 * lib/estudo/gerador/criar — o estudo do GRUPO nasce do esqueleto: árvore = as 4 fases com as lições; `coletivo`,
 * `dominio`, `mapa` (partes + tarefas, que a fatia 3 vira EstudoTarefa) e `geracao` (o progresso da fila).
 * O limite diário é uma RESERVA: o uso é gravado antes de chamar o modelo (dois cliques ao mesmo tempo não furam) e
 * devolvido se a geração falhar (falha nossa não gasta a vaga da pessoa).
 */
import { novoIdNo, validarArvore } from "@/lib/estudo/arvore";
import type { NoEstudo } from "@/lib/estudo/tipos";
import type { Esqueleto, ParteGerada, TarefaGerada } from "./esqueleto";
import type { Dominio } from "./tipos";
import { licoesChave } from "./chave";

type Env = Record<string, string | undefined>;

export type Geracao = {
  estado: "gerando" | "pronto" | "erro";
  total: number; feitas: number; falhas: number;
  /** ids das lições na ordem da trilha (a ordem da fila) */
  ordem: string[];
  /** o objetivo de 1 linha de cada lição (o contexto da fila) */
  objetivos: Record<string, string>;
  /** as lições-chave (a introdução e os conceitos mais difíceis, ./chave): ganham vídeo curado */
  chave?: string[];
  /** as lições já escritas (a contagem idempotente: feitas = o tamanho desta lista) */
  prontas?: string[];
  /** as lições que esgotaram as tentativas (contarFalha) */
  falharam?: string[];
  /** quando alguma lição deu notícia por último (ms); parada há mais de PARADA_MS = retomar */
  tocadaEm?: number;
};
export type MapaGerado = { partes: ParteGerada[]; tarefas: TarefaGerada[] };

export type GeracaoDb = {
  estudo: { create(a: { data: Record<string, unknown> }): Promise<{ id: string }> };
  estudoGeracaoUso: {
    create(a: { data: { userId: string; createdAt?: Date } }): Promise<{ id: string }>;
    count(a: { where: { userId: string; createdAt: { gte: Date } } }): Promise<number>;
    delete(a: { where: { id: string } }): Promise<unknown>;
    update(a: { where: { id: string }; data: { estudoId: string } }): Promise<unknown>;
  };
};

const DIA_MS = 24 * 3600_000;

/** estudos gerados por pessoa em 24 h (ESTUDO_GERADOR_POR_DIA; inválido ou < 1 → 2) */
export function limiteDiario(env: Env = process.env): number {
  const n = Number(env.ESTUDO_GERADOR_POR_DIA);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 2;
}

/** reserva uma geração: o id do uso, ou null se a pessoa já passou do limite (aí nada fica gravado) */
export async function reservarGeracao(db: GeracaoDb, userId: string, superAdmin: boolean, agora: Date = new Date(), env: Env = process.env): Promise<string | null> {
  const uso = await db.estudoGeracaoUso.create({ data: { userId, createdAt: agora } });
  if (superAdmin) return uso.id;
  const n = await db.estudoGeracaoUso.count({ where: { userId, createdAt: { gte: new Date(agora.getTime() - DIA_MS) } } });
  if (n <= limiteDiario(env)) return uso.id;
  await db.estudoGeracaoUso.delete({ where: { id: uso.id } });
  return null;
}

/** a geração falhou: a vaga volta */
export async function liberarGeracao(db: GeracaoDb, usoId: string): Promise<void> {
  await db.estudoGeracaoUso.delete({ where: { id: usoId } }).catch(() => undefined);
}

export async function criarEstudoGerado(db: GeracaoDb, a: { userId: string; tema: string; dominio: Dominio; esqueleto: Esqueleto; usoId: string }): Promise<{ id: string; ordem: string[] }> {
  const objetivos: Record<string, string> = {}, titulosChave = licoesChave(a.esqueleto.fases), chave: string[] = [];
  const arvore: NoEstudo[] = validarArvore(a.esqueleto.fases.map((f) => ({
    id: novoIdNo(), tipo: "modulo", titulo: f.titulo,
    filhos: f.licoes.map((l) => { const id = novoIdNo(); objetivos[id] = l.objetivo; if (titulosChave.has(l.titulo)) chave.push(id); return { id, tipo: "licao", titulo: l.titulo, filhos: [] }; }),
  })));
  const ordem = arvore.flatMap((m) => m.filhos.filter((l) => l.tipo === "licao").map((l) => l.id));
  const geracao: Geracao = { estado: "gerando", total: ordem.length, feitas: 0, falhas: 0, ordem, objetivos, chave, prontas: [], falharam: [], tocadaEm: Date.now() };
  const mapa: MapaGerado = { partes: a.esqueleto.partes, tarefas: a.esqueleto.tarefas };
  const e = await db.estudo.create({ data: {
    ownerId: a.userId, titulo: a.esqueleto.titulo || a.tema.trim().slice(0, 120) || "Estudo",
    arvore, coletivo: true, dominio: a.dominio, mapa, geracao,
  } });
  await db.estudoGeracaoUso.update({ where: { id: a.usoId }, data: { estudoId: e.id } });
  return { id: e.id, ordem };
}
