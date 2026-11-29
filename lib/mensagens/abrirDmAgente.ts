/**
 * lib/mensagens/abrirDmAgente.ts — abre (ou cria) a conversa 1:1 da pessoa com um agente nas Mensagens (Canal.dmAgente).
 * Saiu da rota /api/mensagens/agente (P1) pra servir também ao Examiner do P4, que abre a conversa pelo servidor.
 * Corrida (duas abas criando ao mesmo tempo): vale a mais antiga; a recém-criada, vazia, sai.
 */
export type DbDm = {
  canal: {
    findMany(a: { where: { ownerId: string; dmAgente: string }; orderBy: { createdAt: "asc" }; take: number }): Promise<{ id: string }[]>;
    create(a: { data: Record<string, unknown> }): Promise<{ id: string }>;
    delete(a: { where: { id: string } }): Promise<unknown>;
  };
};

export async function abrirDmAgente(db: DbDm, userId: string, agentKey: string, nome: string): Promise<{ canalId: string; criado: boolean }> {
  const where = { ownerId: userId, dmAgente: agentKey };
  const [ja] = await db.canal.findMany({ where, orderBy: { createdAt: "asc" }, take: 1 });
  if (ja) return { canalId: ja.id, criado: false };
  const canal = await db.canal.create({ data: { ownerId: userId, titulo: nome, acesso: "privado", membros: [], agentes: [agentKey], dmAgente: agentKey } });
  const [maisVelha] = await db.canal.findMany({ where, orderBy: { createdAt: "asc" }, take: 1 });
  if (maisVelha && maisVelha.id !== canal.id) {
    await db.canal.delete({ where: { id: canal.id } }).catch(() => undefined);
    return { canalId: maisVelha.id, criado: false };
  }
  return { canalId: canal.id, criado: true };
}
