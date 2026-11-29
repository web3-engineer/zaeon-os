/**
 * lib/estudo/salvar — o SALVAR AUTOMÁTICO: o que a conversa de um estudo gera cai na lição dela.
 * Nunca lança para quem chama de propósito (os ganchos fazem .catch); conversa sem lição não salva nada.
 */
import { podeEscrever } from "@/lib/cartolina/access";
import type { StructuredAnswer } from "@/lib/agent/contracts";
import { textoDaResposta } from "@/lib/blueprint/patch";
import { arquivosDoTexto } from "./extrair";
import { criarArquivo, papelNoEstudo, type EstudoDb } from "./server";
import type { TipoArquivo } from "./tipos";

type ConversaRow = { estudoId: string | null; noId: string | null };
/** o recorte do db: o do repositório + a busca da conversa */
export type SalvarDb = EstudoDb & {
  conversation: { findFirst(a: { where: { userId: string; scopeId: string; surface?: string }; orderBy: { updatedAt: "desc" } }): Promise<ConversaRow | null> };
};

export function tipoDoKind(kind: string): TipoArquivo {
  if (kind === "diagram") return "diagrama";
  if (kind === "aula") return "aula";
  if (kind === "image" || kind === "anatomia") return "imagem";
  return "documento";
}

/** conversa → estudo/lição onde o usuário PODE escrever; senão null (ou temEstudo sem lição) */
async function destino(db: SalvarDb, userId: string, scopeId: string, surface?: string): Promise<{ temEstudo: boolean; estudoId?: string; noId?: string }> {
  const conv = await db.conversation.findFirst({ where: { userId, scopeId, ...(surface ? { surface } : {}) }, orderBy: { updatedAt: "desc" } });
  if (!conv?.estudoId) return { temEstudo: false };
  if (!conv.noId) return { temEstudo: true };
  const r = await papelNoEstudo(db, conv.estudoId, userId);
  if (!r || !podeEscrever(r.papel)) return { temEstudo: true };
  return { temEstudo: true, estudoId: conv.estudoId, noId: conv.noId };
}

export async function salvarDoTurno(db: SalvarDb, a: { userId: string; scopeId: string | null; prompt: string; answer: Partial<StructuredAnswer> }): Promise<{ temEstudo: boolean; salvos: number }> {
  if (!a.scopeId) return { temEstudo: false, salvos: 0 };
  const d = await destino(db, a.userId, a.scopeId);
  if (!d.estudoId || !d.noId) return { temEstudo: d.temEstudo, salvos: 0 };
  let salvos = 0;
  const base = { estudoId: d.estudoId, noId: d.noId, origem: "chat" as const, autorId: a.userId, conversaId: a.scopeId };
  for (const f of arquivosDoTexto(textoDaResposta(a.answer), a.prompt)) {
    const r = await criarArquivo(db, { ...base, nome: f.nome, tipo: f.tipo, conteudo: f.conteudo, lang: f.lang, chave: `turno:${a.scopeId}:${f.hash}` });
    if (r.ok && r.novo) salvos++;
  }
  const tcc = a.answer.tcc;
  if (tcc?.workId) {
    const r = await criarArquivo(db, { ...base, nome: (tcc.titulo || "Trabalho").slice(0, 120), tipo: "documento", ref: { research: tcc.workId }, chave: `research:${tcc.workId}` });
    if (r.ok && r.novo) salvos++;
  }
  return { temEstudo: true, salvos };
}

export async function anexarArtefato(db: SalvarDb, a: { userId: string; surface: string; scopeId: string; bloco: { studioKind: string; artifactId: string; title?: string } }): Promise<boolean> {
  const d = await destino(db, a.userId, a.scopeId, a.surface);
  if (!d.estudoId || !d.noId) return false;
  const r = await criarArquivo(db, {
    estudoId: d.estudoId, noId: d.noId, nome: (a.bloco.title || a.bloco.studioKind).slice(0, 120), tipo: tipoDoKind(a.bloco.studioKind),
    ref: { studio: a.bloco.artifactId }, origem: "chat", autorId: a.userId, conversaId: a.scopeId, chave: `studio:${a.bloco.artifactId}`,
  });
  return r.ok;
}
