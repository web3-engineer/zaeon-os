/**
 * /api/mensagens/grupo/[id] — #998 PR 2 (item 12): as informações do grupo.
 *   GET   → { titulo, souAdmin, daTurma, pessoas: [{ id, nome, avatar, admin }], agentes } — quem está no grupo AGORA
 *   PATCH { titulo } | { adicionar: userId[] } | { remover: userId } — só quem criou o grupo (decisão da Giulia, 26/12); só
 *         entram contatos dela. #1026 PR 2: quem foi removido recebe o aviso, com a tela aberta ou quando voltar
 * O grupo da turma de um estudo (salaColetivaId) segue quem participa do estudo: ali não se adiciona, remove nem se sai por aqui.
 * Sair: POST …/sair.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma, isObjectId, agentesDoCanal, pessoas } from "@/lib/canal/server";
import { podeGerir } from "@/lib/canal/gate";
import { EV_MENSAGEM, EV_REMOVIDO, publicarPusher } from "@/lib/canal/realtime";
import { entrarComoMembro, sairComoMembro, type DbAtomico } from "@/lib/canal/atomico";
import { anunciarEntrada } from "@/lib/canal/presenca";
import { mesmaOrigem } from "@/lib/estudo/rota";
import { jsonSemCache } from "@/lib/mensagens/acoesServidor";
import { avisarQueChegou } from "@/lib/mensagens/aoVivo.server";
import { acharGrupo, MAX_MEMBROS_GRUPO, meusContatos } from "@/lib/mensagens/grupoServidor";
import { anotarRemovido, esquecerRemovido } from "@/lib/mensagens/removido";

type Ctx = { params: { id: string } };
type Grupo = { id: string; ownerId: string; titulo: string; membros: string[]; agentes: string[]; salaColetivaId?: string | null };

async function info(canal: Grupo, eu: string) {
  const ids = [...new Set([canal.ownerId, ...(canal.membros ?? [])])];
  const [gente, agentes] = await Promise.all([pessoas(ids), agentesDoCanal(eu, canal.agentes)]);
  return {
    titulo: canal.titulo, souAdmin: canal.ownerId === eu, daTurma: !!canal.salaColetivaId,
    pessoas: ids.map((id) => ({ id, nome: gente.get(id)?.nome ?? "Alguém", avatar: gente.get(id)?.avatar ?? null, admin: id === canal.ownerId })),
    agentes: agentes.filter((a) => (canal.agentes ?? []).includes(a.agentKey)).map((a) => ({ chave: a.agentKey, nome: a.nome, avatar: a.avatarUrl ?? null })),
  };
}

export async function GET(_req: Request, { params }: Ctx) {
  const r = await acharGrupo(params.id); if (r instanceof Response) return r;
  return jsonSemCache(await info(r.canal, r.u.id));
}

export async function PATCH(req: Request, { params }: Ctx) {
  if (!mesmaOrigem(req)) return jsonSemCache({ error: "Forbidden" }, 403);
  const r = await acharGrupo(params.id); if (r instanceof Response) return r;
  const { u, canal } = r;
  if (!podeGerir(canal, u.id)) return jsonSemCache({ error: "Só quem criou o grupo pode mudar isso." }, 403);
  const b = (await req.json().catch(() => ({}))) as { titulo?: unknown; adicionar?: unknown; remover?: unknown };
  let quemRecebe: { id: string; ownerId: string; membros: string[] } | null = null;

  if (b?.titulo !== undefined) {
    const titulo = String(b.titulo ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!titulo) return jsonSemCache({ error: "Dê um nome ao grupo." }, 400);
    await prisma.canal.updateMany({ where: { id: canal.id }, data: { titulo } });
  } else if (b?.remover !== undefined) {
    if (canal.salaColetivaId) return jsonSemCache({ error: "Este grupo é da turma de um estudo: quem sai do estudo sai daqui." }, 400);
    const quem = b.remover;
    if (!isObjectId(quem) || quem === canal.ownerId) return jsonSemCache({ error: "Escolha uma pessoa do grupo." }, 400);
    const saiu = await sairComoMembro(prisma as unknown as DbAtomico, canal.id, quem);
    if (!saiu) return jsonSemCache({ error: "Não deu para remover a pessoa. Tente de novo." }, 409);
    // "nao-estava": saiu sozinha, ou foi um toque duplo — não anuncia de novo
    if (saiu === "saiu") {
      const p = (await pessoas([quem]).catch(() => new Map())).get(quem);
      const por = (u.name || "").trim() || "Alguém";
      await anotarRemovido(canal.id, quem, u.id);
      await anunciarEntrada({ criar: (d) => prisma.canalMensagem.create({ data: d }), publicar: publicarPusher, evento: EV_MENSAGEM },
        canal.id, { id: quem, nome: p?.nome ?? null, avatar: p?.avatar ?? null }, { removido: true, grupo: true, por });
      await publicarPusher(canal.id, EV_REMOVIDO, { userId: quem, por });
      quemRecebe = canal; // a lista de antes: quem saiu também precisa saber
    }
  } else {
    if (canal.salaColetivaId) return jsonSemCache({ error: "Este grupo é da turma de um estudo: quem entra no estudo entra aqui." }, 400);
    const jaEsta = new Set([canal.ownerId, ...(canal.membros ?? [])]);
    const novos = [...new Set((Array.isArray(b?.adicionar) ? b.adicionar : []).filter(isObjectId))].filter((id) => !jaEsta.has(id));
    if (!novos.length) return jsonSemCache({ error: "Escolha pelo menos uma pessoa." }, 400);
    if ((canal.membros ?? []).length + novos.length > MAX_MEMBROS_GRUPO) return jsonSemCache({ error: `No máximo ${MAX_MEMBROS_GRUPO} pessoas.` }, 400);
    const contatos = await meusContatos(u.id, novos);
    if (novos.some((id) => !contatos.has(id))) return jsonSemCache({ error: "Só dá para pôr no grupo quem já é seu contato." }, 400);
    const gente = await pessoas(novos);
    await esquecerRemovido(canal.id, novos).catch(() => undefined);
    for (const id of novos) {
      if ((await entrarComoMembro(prisma as unknown as DbAtomico, canal.id, id)) !== "entrou") continue;
      await anunciarEntrada({ criar: (d) => prisma.canalMensagem.create({ data: d }), publicar: publicarPusher, evento: EV_MENSAGEM },
        canal.id, { id, nome: gente.get(id)?.nome ?? null, avatar: gente.get(id)?.avatar ?? null }, { grupo: true });
    }
  }
  const agora = (await prisma.canal.findUnique({ where: { id: canal.id } })) ?? canal;
  await avisarQueChegou(quemRecebe ?? agora, u.id); // a lista de quem está no grupo recarrega (nome novo, gente nova)
  return jsonSemCache(await info(agora, u.id));
}
