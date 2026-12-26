/**
 * lib/mensagens/grupoServidor.ts — o que as rotas do grupo têm em comum (SERVER): quem é meu contato, e o grupo pedido.
 */
import { prisma, sessaoUsuario, isObjectId } from "@/lib/canal/server";
import { podeLer } from "@/lib/canal/gate";
import { exigirMensagens } from "./flags";
import { jsonSemCache } from "./acoesServidor";

export const MAX_MEMBROS_GRUPO = 30;

/** dos ids pedidos, os que são meus contatos: o outro lado de uma conversa privada comigo */
export async function meusContatos(eu: string, pedidos: string[]): Promise<Set<string>> {
  if (!pedidos.length) return new Set();
  const dms = await prisma.canal.findMany({
    where: { OR: [{ ownerId: eu, dmCom: { in: pedidos } }, { ownerId: { in: pedidos }, dmCom: eu }] },
    select: { ownerId: true, dmCom: true },
  });
  return new Set(dms.map((c) => (c.ownerId === eu ? c.dmCom : c.ownerId)).filter((x): x is string => !!x));
}

/** #998 PR 2 (item 12): o grupo e quem pede — só quem está nele (conversa a dois ou com agente não é grupo) */
export async function acharGrupo(id: string) {
  const off = exigirMensagens(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return jsonSemCache({ error: "Unauthorized" }, 401);
  if (!isObjectId(id)) return jsonSemCache({ error: "Not found" }, 404);
  const canal = await prisma.canal.findUnique({ where: { id } });
  if (!canal || !podeLer(canal, u.id) || canal.dmCom || canal.dmAgente) return jsonSemCache({ error: "Not found" }, 404);
  return { u, canal };
}
