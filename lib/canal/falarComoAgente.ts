/**
 * lib/canal/falarComoAgente.ts — o SERVIDOR fala como um agente num canal, fora de um turno do harness (P4: o Examiner
 * fazendo as perguntas do exame). Grava a CanalMensagem do agente, sobe o canal na lista e publica ao vivo (Pusher).
 */
import { EV_MENSAGEM, type MensagemWire } from "@/lib/canal/wire";
import type { Publicar } from "@/lib/canal/realtime";

export type DbFala = {
  canalMensagem: { create(a: { data: Record<string, unknown> }): Promise<{ id: string; canalId: string; texto: string; createdAt: Date }> };
  canal: { updateMany(a: { where: { id: string }; data: Record<string, unknown> }): Promise<unknown> };
};

export async function falarComoAgente(db: DbFala, publicar: Publicar, e: { canalId: string; agentKey: string; nome: string; avatar: string | null; texto: string }): Promise<MensagemWire> {
  const row = await db.canalMensagem.create({ data: { canalId: e.canalId, autorTipo: "agente", autorId: e.agentKey, texto: e.texto, mencoes: [] } });
  await db.canal.updateMany({ where: { id: e.canalId }, data: { updatedAt: new Date() } }).catch(() => undefined);
  const wire: MensagemWire = {
    id: row.id, canalId: row.canalId, autorTipo: "agente", autorId: e.agentKey, texto: row.texto, mencoes: [],
    createdAt: new Date(row.createdAt).toISOString(), autorNome: e.nome, autorAvatar: e.avatar,
  };
  await publicar(e.canalId, EV_MENSAGEM, wire);
  return wire;
}
