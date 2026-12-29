/**
 * lib/agent/memoria-reembed.ts — preenche o vetor NOVO (Qwen3 da casa, campo `embeddingLocal`) nas lembranças
 * gravadas antes da troca de embedder (dez/2026), que só têm o vetor do Gemini (`embedding`, 1536).
 *
 * Puro de I/O: recebe a coleção (driver `mongodb`) e o embedder. Quem roda é `scripts/memoria-reembed.ts`.
 * Idempotente (só pega quem ainda não tem o campo novo) e nunca apaga nada — o vetor antigo fica no documento.
 */
import { EMBED_DIM, VECTOR_PATH, type EmbedFn } from "@/lib/agent/memory";

/** O mínimo do driver que isto usa (a coleção real do `mongodb` serve). */
export interface ColecaoReembed {
  countDocuments(filtro: Record<string, unknown>): Promise<number>;
  find(filtro: Record<string, unknown>, o?: { projection?: Record<string, unknown> }): {
    sort(s: Record<string, 1 | -1>): { limit(n: number): { toArray(): Promise<{ _id: unknown; text?: unknown }[]> } };
  };
  updateOne(filtro: Record<string, unknown>, mudanca: Record<string, unknown>): Promise<unknown>;
}

export type ResultadoReembed = { faltavam: number; feitos: number; falhas: number };

/** Quem ainda não tem o vetor novo (e tem texto para embedar). */
export const FILTRO_SEM_VETOR_NOVO: Record<string, unknown> = { [VECTOR_PATH]: { $exists: false }, text: { $type: "string" } };

/**
 * Re-embeda em lotes, na ordem do `_id`. `aplicar: false` só conta. Um lote que falha é contado e PULADO (a rodada
 * segue; rodar de novo pega o que ficou). `limite` corta a rodada (parcela).
 */
export async function reembedarColecao(
  col: ColecaoReembed,
  embed: EmbedFn,
  o: { aplicar: boolean; lote?: number; limite?: number; aviso?: (m: string) => void } = { aplicar: false },
): Promise<ResultadoReembed> {
  const faltavam = await col.countDocuments(FILTRO_SEM_VETOR_NOVO);
  if (!o.aplicar || faltavam === 0) return { faltavam, feitos: 0, falhas: 0 };
  const lote = Math.max(1, o.lote ?? 16);
  const limite = o.limite && o.limite > 0 ? o.limite : Infinity;
  let feitos = 0, falhas = 0;
  let depoisDe: unknown = undefined;
  while (feitos + falhas < limite) {
    const filtro = depoisDe === undefined ? FILTRO_SEM_VETOR_NOVO : { ...FILTRO_SEM_VETOR_NOVO, _id: { $gt: depoisDe } };
    const docs = await col.find(filtro, { projection: { _id: 1, text: 1 } }).sort({ _id: 1 }).limit(Math.min(lote, limite - feitos - falhas)).toArray();
    if (docs.length === 0) break;
    depoisDe = docs[docs.length - 1]!._id;
    try {
      const vetores = await embed(docs.map((d) => String(d.text ?? "")), EMBED_DIM, "documento");
      if (vetores.length !== docs.length) throw new Error("contagem_de_vetores");
      for (let i = 0; i < docs.length; i++) {
        // o filtro repete a condição: se outro processo já preencheu, não regrava
        await col.updateOne({ _id: docs[i]!._id, [VECTOR_PATH]: { $exists: false } }, { $set: { [VECTOR_PATH]: vetores[i] } });
        feitos++;
      }
    } catch (e) {
      falhas += docs.length;
      o.aviso?.(`lote pulado (${docs.length}): ${String((e as Error)?.message ?? e).slice(0, 160)}`);
    }
  }
  return { faltavam, feitos, falhas };
}
