/**
 * lib/mensagens/historicoServidor.ts — #998 (item 2): o que as rotas das mensagens antigas e da busca têm em comum
 * (SERVER): quem pede lê esta conversa, e desde quando (quem apagou a conversa para si não vê o que veio antes).
 */
import { prisma, sessaoUsuario, exigirFlag, isObjectId } from "@/lib/canal/server";
import { podeLer } from "@/lib/canal/gate";
import { jsonSemCache } from "./acoesServidor";

export async function quemLe(canalId: string) {
  const off = exigirFlag(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return jsonSemCache({ error: "Unauthorized" }, 401);
  if (!isObjectId(canalId)) return jsonSemCache({ error: "Not found" }, 404);
  const canal = await prisma.canal.findUnique({ where: { id: canalId } });
  if (!canal || !podeLer(canal, u.id)) return jsonSemCache({ error: "Not found" }, 404);
  const minha = await prisma.canalLeitura.findUnique({ where: { canalId_userId: { canalId: canal.id, userId: u.id } }, select: { apagadaAte: true } });
  return { u, canal, desde: minha?.apagadaAte ?? null };
}
