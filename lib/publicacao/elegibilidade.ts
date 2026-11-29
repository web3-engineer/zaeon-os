/**
 * lib/publicacao/elegibilidade.ts — quem pode publicar COM SELO (P4). PURO.
 *   trilhaDoTrabalho: qual trilha habilita este trabalho — a do pedido, se veio de um; senão, pelo tema (título +
 *                     começo do texto), entre as trilhas ATIVAS (QUEST_PROVA).
 *   elegivel: todos os módulos da trilha aprovados na prova do servidor (QuestProva, P3) — e o que falta, com título.
 */
import { cursoDoTema } from "@/lib/pedidos/pedidos";
import { questsAtivas } from "@/lib/pedidos/quests";

export function trilhaDoTrabalho(e: { titulo: string; texto: string; pedidoCursoId?: string | null }): string | null {
  if (e.pedidoCursoId) return e.pedidoCursoId;
  return cursoDoTema(`${e.titulo} ${e.texto.slice(0, 2_000)}`, questsAtivas());
}

export type ModuloTrilha = { id: string; titulo: string };

export function elegivel(aprovados: ReadonlySet<string>, nos: readonly ModuloTrilha[]): { ok: boolean; faltam: ModuloTrilha[] } {
  const faltam = nos.filter((n) => !aprovados.has(n.id));
  return { ok: nos.length > 0 && faltam.length === 0, faltam };
}
