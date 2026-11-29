/**
 * lib/estudo/virar — "Virar estudo": a conversa vira um estudo (título dela, árvore proposta), fica ligada à 1ª lição e
 * os artefatos já gravados nas mensagens dela caem na lição. Db e geração injetáveis.
 */
import { blocoDaMensagem } from "@/lib/chat/bloco";
import type { GenJson } from "@/lib/map/gatekeeper";
import { primeiraLicao } from "./arvore";
import { proporArvore } from "./propor";
import { criarEstudo, type EstudoDb } from "./server";
import { anexarArtefato, type SalvarDb } from "./salvar";

type Conv = { id: string; title: string | null; tituloSugerido: string | null; estudoId: string | null };
export type VirarDb = EstudoDb & {
  conversation: EstudoDb["conversation"] & {
    findFirst(a: { where: { userId: string; scopeId: string }; orderBy: { updatedAt: "desc" } }): Promise<(Conv & { estudoId: string | null; noId: string | null }) | null>;
    update(a: { where: { id: string }; data: { estudoId: string; noId?: string } }): Promise<unknown>;
  };
  chatMessage: { findMany(a: { where: { conversationId: string }; orderBy: { at: "asc" }; select: { meta: true } }): Promise<{ meta: unknown }[]> };
};

export async function virarEstudo(db: VirarDb, a: { userId: string; scopeId: string; gen?: GenJson }): Promise<{ ok: true; id: string; rev: number } | { ok: false; motivo: "nao_existe" } | { ok: false; motivo: "conflito"; estudoId: string }> {
  const conv = await db.conversation.findFirst({ where: { userId: a.userId, scopeId: a.scopeId }, orderBy: { updatedAt: "desc" } });
  if (!conv) return { ok: false, motivo: "nao_existe" };
  if (conv.estudoId) return { ok: false, motivo: "conflito", estudoId: conv.estudoId };
  const titulo = (conv.title || conv.tituloSugerido || "").trim() || "Meu estudo";
  const arvore = await proporArvore(titulo, a.gen);
  const e = await criarEstudo(db, { ownerId: a.userId, titulo, arvore });
  const lic = primeiraLicao(arvore);
  await db.conversation.update({ where: { id: conv.id }, data: { estudoId: e.id, ...(lic ? { noId: lic } : {}) } });
  const msgs = await db.chatMessage.findMany({ where: { conversationId: conv.id }, orderBy: { at: "asc" }, select: { meta: true } }).catch(() => []);
  for (const m of msgs) {
    const bloco = blocoDaMensagem(m);
    if (bloco) await anexarArtefato(db as unknown as SalvarDb, { userId: a.userId, scopeId: a.scopeId, bloco }).catch(() => false);
  }
  return { ok: true, id: e.id, rev: e.rev };
}
