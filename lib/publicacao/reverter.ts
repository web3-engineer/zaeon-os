/**
 * lib/publicacao/reverter.ts — a curadoria tirou do ar (recusou ou apagou) uma pesquisa COM SELO (P4):
 * a AURA do estudo publicado é revertida (auditável) e o pedido que ela tinha fechado volta a ficar ABERTO.
 * A credencial na Solana é soulbound e fica — ela registra que o exame foi aprovado, não que a pesquisa está no ar.
 */
export type PesquisaComSelo = { id: string; contaId: string | null; seloVerificado?: boolean | null; pedidoId?: string | null };

export type DbReverter = {
  pedidoEstudo: { updateMany(a: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }> };
};

export async function reverterSelo(
  db: DbReverter,
  p: PesquisaComSelo,
  motivo: string,
  reverse: (input: { userId: string; source: "study_published"; refId: string; reason: string }) => Promise<unknown>,
): Promise<void> {
  if (!p.seloVerificado) return;
  if (p.contaId) await reverse({ userId: p.contaId, source: "study_published", refId: p.id, reason: motivo }).catch(() => undefined);
  if (p.pedidoId) {
    await db.pedidoEstudo.updateMany({
      where: { id: p.pedidoId, status: "publicado" },
      data: { status: "aberto", pesquisaId: null, responsavelId: null, assumidoAte: null },
    }).catch(() => undefined);
  }
}
