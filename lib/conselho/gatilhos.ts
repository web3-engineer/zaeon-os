/**
 * lib/conselho/gatilhos.ts — quando a árvore do conselho avança (K4), a partir do que a Sala já grava.
 *
 * Estudo do GRUPO (tem EstudoTarefa):
 *   fase2            a 1ª lição da fase "Prova de conceito" feita por alguém
 *   produto_provada  a 1ª tarefa provada ligada a uma parte da fase 3
 *   quase_final      todas as tarefas não finais provadas
 *   concluido        o estudo tem `concluidoEm`
 * Estudo INDIVIDUAL (sem tarefas): frações das lições feitas pelo dono (25 / 50 / 80 / 100%).
 *
 * `conferirGatilhos` é o gancho de 1 linha da Sala (progresso e tarefa provada): reavalia tudo e pede ao
 * orquestrador os níveis alcançados. É idempotente — `niveisParaAbrir` nunca pula nem reabre.
 */
import { gatilhosAutomaticos } from "./ciclo";
import { validarArvore } from "@/lib/estudo/arvore";
import { licoesEmOrdem, limparMapa } from "@/lib/estudo/progressoAluno";
import { FASES } from "@/lib/estudo/gerador/tipos";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { GATILHOS_EM_ORDEM, NO_MODULO_CONSELHO, gatilhoDoProgresso, type GatilhoArvore } from "./arvore";
import { conselhoOn } from "./flag";
import { avancarArvore, type DepsOrq } from "./orquestrador";

type Obj = Record<string, any>;
const ORDEM: GatilhoArvore[] = ["fase2", "produto_provada", "quase_final", "concluido"];

/** PURO: os gatilhos já alcançados num estudo INDIVIDUAL (cumulativos: 80% implica 25% e 50%). */
export function gatilhosDoIndividuo(licoes: number, feitas: number): GatilhoArvore[] {
  const ate = licoes > 0 ? gatilhoDoProgresso(Math.min(1, feitas / licoes)) : null;
  return ate ? ORDEM.slice(0, ORDEM.indexOf(ate) + 1) : [];
}

/** As lições da fase "Prova de conceito": o módulo com esse título, ou o 2º módulo. */
export function licoesDaFase2(arvore: NoEstudo[]): string[] {
  const modulo = arvore.find((m) => m.titulo?.trim().toLowerCase() === FASES[1].toLowerCase()) ?? arvore.filter((m) => m.id !== NO_MODULO_CONSELHO)[1];
  return modulo ? licoesEmOrdem([modulo]).map((l) => l.no.id) : [];
}

/** PURO: os gatilhos já alcançados num estudo do GRUPO. */
export function gatilhosDoGrupo(a: { arvore: NoEstudo[]; mapa: unknown; tarefas: { estado: string; final?: boolean | null; parte?: string | null }[]; feitasPorAlguem: string[]; concluido: boolean }): GatilhoArvore[] {
  const out = new Set<GatilhoArvore>();
  const fase2 = new Set(licoesDaFase2(a.arvore));
  if (a.feitasPorAlguem.some((id) => fase2.has(id))) out.add("fase2");
  const partes = Array.isArray((a.mapa as Obj | null)?.partes) ? ((a.mapa as Obj).partes as Obj[]) : [];
  const faseDaParte = (nome?: string | null) => Number(partes.find((p) => p?.nome === nome)?.fase ?? 0);
  if (a.tarefas.some((t) => t.estado === "provada" && !t.final && faseDaParte(t.parte) === 3)) out.add("produto_provada");
  const naoFinais = a.tarefas.filter((t) => !t.final);
  if (naoFinais.length && naoFinais.every((t) => t.estado === "provada")) out.add("quase_final");
  if (a.concluido) out.add("concluido");
  return ORDEM.filter((g) => out.has(g));
}

export type GatilhosDb = {
  estudo: { findUnique(a: { where: { id: string } }): Promise<Obj | null> };
  estudoMembro: { findMany(a: { where: Obj }): Promise<{ userId: string }[]> };
  estudoTarefa: { findMany(a: { where: Obj }): Promise<Obj[]> };
  user: { findMany(a: { where: { id: { in: string[] } }; select?: Obj }): Promise<Obj[]> };
};

/** Lê o estado da Sala e pede ao orquestrador cada gatilho alcançado, em ordem. Devolve os níveis que abriram. */
export async function reavaliarGatilhos(d: DepsOrq, estudoId: string): Promise<number[]> {
  if (!conselhoOn(d.env)) return [];
  const db = d.db as unknown as GatilhosDb;
  const estudo = await db.estudo.findUnique({ where: { id: estudoId } });
  if (!estudo) return [];
  // C9: do ciclo 2 em diante os gatilhos da Sala já estão TODOS alcançados; quem anda é o dono (senão abriria ciclo sem fim)
  const conselho = await d.db.conselhoEstudo.findUnique({ where: { estudoId } });
  if (!conselho || !gatilhosAutomaticos(conselho.ciclo)) return [];
  let arvore: NoEstudo[] = [];
  try { arvore = validarArvore(estudo.arvore); } catch { arvore = []; }
  const [tarefas, gente] = await Promise.all([db.estudoTarefa.findMany({ where: { estudoId } }).catch(() => [] as Obj[]), db.estudoMembro.findMany({ where: { estudoId } }).catch(() => [])]);
  const pessoas = [...new Set([String(estudo.ownerId), ...gente.map((g) => g.userId)])];
  const users = await db.user.findMany({ where: { id: { in: pessoas } }, select: { id: true, progressoEstudos: true } }).catch(() => [] as Obj[]);
  const feitasDe = (userId: string) => limparMapa(users.find((u) => u.id === userId)?.progressoEstudos)[estudoId]?.feitas ?? [];
  const ids = new Set(licoesEmOrdem(arvore.filter((m) => m.id !== NO_MODULO_CONSELHO)).map((l) => l.no.id)); // a lição "Atas" não é progresso de ninguém
  const alcancados = tarefas.length
    ? gatilhosDoGrupo({ arvore, mapa: estudo.mapa, tarefas: tarefas as never, feitasPorAlguem: pessoas.flatMap(feitasDe), concluido: !!estudo.concluidoEm })
    : gatilhosDoIndividuo(ids.size, feitasDe(String(estudo.ownerId)).filter((f) => ids.has(f)).length);
  const abertos: number[] = [];
  for (const g of GATILHOS_EM_ORDEM) {
    if (!alcancados.includes(g)) continue;
    abertos.push(...(await avancarArvore(d, estudoId, g)).niveis);
  }
  return abertos;
}

/** O gancho da Sala (1 linha, `.catch`): flag desligada = não carrega nada nem toca no banco. */
export async function conferirGatilhos(estudoId: string, env: Record<string, string | undefined> = process.env): Promise<number[]> {
  if (!conselhoOn(env)) return [];
  const { depsReais } = await import("./deps.server");
  return reavaliarGatilhos(await depsReais(), estudoId);
}
