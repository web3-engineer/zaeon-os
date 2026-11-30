/**
 * lib/publicacao/aprovar.ts — exame APROVADO → publicar com selo (lib/publicacao/publicar) com os efeitos de verdade:
 * Prisma, a credencial "study-published" (Crossmint), AURA e o aviso a quem pediu, no chat do Examiner DESSA pessoa.
 * Falhou (banco/credencial) → null: o Examiner avisa que aprovou mas não conseguiu publicar agora.
 */
import type { ExameRow } from "./responder";
import { linkDaPesquisa } from "./responder";
import { EXAMINER } from "./server";

export async function aoAprovarExame(exame: ExameRow): Promise<{ slug: string; pendente?: true } | null> {
  try {
    const { prisma } = await import("@/src/lib/prisma");
    const { publicarVerificado } = await import("./publicar");
    const { abrirDmAgente } = await import("@/lib/mensagens/abrirDmAgente");
    const { falarComoAgente } = await import("@/lib/canal/falarComoAgente");
    const { publicarPusher } = await import("@/lib/canal/realtime");
    const db = prisma as unknown as never;
    const u = await prisma.user.findUnique({ where: { id: exame.userId }, select: { name: true } }).catch(() => null);
    const nomeAutor = u?.name?.trim() || "Alguém";
    return await publicarVerificado(db, { exame, userId: exame.userId, nomeAutor }, {
      emitir: async (userId, input) => (await import("@/lib/solana/credentials")).issueCredential(userId, input),
      grant: async (d, input) => (await import("@/lib/aura/ledger")).grantAura(d as never, input),
      slugLivre: async (titulo) => (await import("@/lib/estudos/pesquisasDb")).slugLivre(titulo),
      avisarQuemPediu: async (pedido, slug) => {
        const { canalId } = await abrirDmAgente(db, pedido.autorId, EXAMINER.agentKey, EXAMINER.nome);
        await falarComoAgente(db, publicarPusher, {
          canalId, agentKey: EXAMINER.agentKey, nome: EXAMINER.nome, avatar: null,
          texto: `O estudo que você pediu, «${pedido.titulo}», foi publicado com selo por ${nomeAutor}: ${linkDaPesquisa(slug)}`,
        });
      },
    });
  } catch (e) {
    console.warn("[publicacao] publicar com selo falhou:", (e as Error)?.message);
    return null;
  }
}
