/**
 * POST /api/mensagens/grupo/[id]/sair — #998 PR 2 (item 12): eu saio do grupo. O grupo e as mensagens continuam para os
 * outros, com a linha "Fulana saiu do grupo". Quem criou também pode sair: o grupo passa para a pessoa que entrou primeiro
 * (alguém precisa poder renomear e adicionar). Sozinha no grupo não dá para sair: não sobraria ninguém com ele.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma } from "@/lib/canal/server";
import { EV_MENSAGEM, EV_REMOVIDO, publicarPusher } from "@/lib/canal/realtime";
import { sairComoMembro, trocarComTentativas, type DbAtomico } from "@/lib/canal/atomico";
import { anunciarEntrada } from "@/lib/canal/presenca";
import { mesmaOrigem } from "@/lib/estudo/rota";
import { jsonSemCache } from "@/lib/mensagens/acoesServidor";
import { avisarQueChegou } from "@/lib/mensagens/aoVivo.server";
import { acharGrupo } from "@/lib/mensagens/grupoServidor";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  if (!mesmaOrigem(req)) return jsonSemCache({ error: "Forbidden" }, 403);
  const r = await acharGrupo(params.id); if (r instanceof Response) return r;
  const { u, canal } = r;
  if (canal.salaColetivaId) return jsonSemCache({ error: "Este grupo é da turma de um estudo: para sair dele, saia do estudo." }, 400);
  let saiu = false;
  if (canal.ownerId === u.id) {
    if (!(canal.membros ?? []).some((m) => m !== u.id)) return jsonSemCache({ error: "Só você está neste grupo. Para tirar da lista, use “Apagar conversa”." }, 409);
    // troca o dono e tira da lista num comando só, e só se nada mudou no meio (alguém entrando ou saindo)
    const t = await trocarComTentativas(
      () => prisma.canal.findUnique({ where: { id: canal.id }, select: { ownerId: true, membros: true } }),
      (c) => {
        const outros = c.membros.filter((m) => m !== u.id);
        return c.ownerId === u.id && outros.length ? { ownerId: outros[0]!, membros: outros.slice(1) } : null;
      },
      async (c, novo) => (await prisma.canal.updateMany({ where: { id: canal.id, ownerId: c.ownerId, membros: { equals: c.membros } }, data: novo })).count,
    );
    saiu = !!t?.mudou;
  } else {
    saiu = (await sairComoMembro(prisma as unknown as DbAtomico, canal.id, u.id)) === "saiu";
  }
  if (!saiu) return jsonSemCache({ error: "Não deu para sair do grupo. Tente de novo." }, 409);
  await anunciarEntrada({ criar: (d) => prisma.canalMensagem.create({ data: d }), publicar: publicarPusher, evento: EV_MENSAGEM },
    canal.id, { id: u.id, nome: u.name, avatar: u.image ?? null }, { removido: true, grupo: true });
  await publicarPusher(canal.id, EV_REMOVIDO, { userId: u.id });
  const agora = await prisma.canal.findUnique({ where: { id: canal.id } });
  if (agora) await avisarQueChegou(agora, u.id);
  return jsonSemCache({ ok: true });
}
