/**
 * lib/mensagens/removido.ts — #1026 PR 2 (item 18): "Ana removeu você do grupo Bio". O aviso fica no cursor da pessoa
 * (CanalLeitura) até ela fechar: quem estava com a Zaeon fechada vê quando voltar.
 */
import { prisma, pessoas } from "@/lib/canal/server";

export type Removido = { canalId: string; titulo: string; por: string };
/** os mais novos; ninguém precisa ler dez avisos iguais */
const MAX_AVISOS = 5;

/** guarda o aviso; se falhar, a pessoa já saiu do mesmo jeito */
export async function anotarRemovido(canalId: string, userId: string, por: string): Promise<void> {
  const where = { canalId_userId: { canalId, userId } }, data = { removidoEm: new Date(), removidoPor: por };
  try {
    await prisma.canalLeitura.upsert({ where, create: { canalId, userId, lidoAte: new Date(0), ...data }, update: data });
  } catch {
    // perdeu a corrida na chave única (canalId, userId): agora o cursor existe
    await prisma.canalLeitura.update({ where, data }).catch((e: unknown) => console.warn("[mensagens] aviso de removido falhou:", (e as Error)?.message));
  }
}

/** voltou para o grupo, ou fechou o aviso */
export const esquecerRemovido = (canalId: string, userIds: string[]) =>
  prisma.canalLeitura.updateMany({ where: { canalId, userId: { in: userIds } }, data: { removidoEm: null, removidoPor: null } });

/** os avisos que `eu` ainda não fechou; `estou` = os grupos em que ela está agora (voltou por outro caminho) */
export async function removidosDe(eu: string, estou: readonly string[]): Promise<Removido[]> {
  const linhas = await prisma.canalLeitura.findMany({
    where: { userId: eu, removidoEm: { gt: new Date(0) }, canalId: { notIn: [...estou] } }, orderBy: { removidoEm: "desc" }, take: MAX_AVISOS,
    select: { canalId: true, removidoPor: true },
  });
  if (!linhas.length) return [];
  const [canais, gente] = await Promise.all([
    prisma.canal.findMany({ where: { id: { in: linhas.map((l) => l.canalId) } }, select: { id: true, titulo: true } }),
    pessoas(linhas.flatMap((l) => (l.removidoPor ? [l.removidoPor] : []))),
  ]);
  const titulos = new Map(canais.map((c) => [c.id, c.titulo]));
  return linhas.flatMap((l) => (titulos.has(l.canalId) ? [{ canalId: l.canalId, titulo: titulos.get(l.canalId)!, por: gente.get(l.removidoPor ?? "")?.nome ?? "Alguém" }] : []));
}
