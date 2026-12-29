import { describe, expect, it, vi } from "vitest";
import { FILTRO_SEM_VETOR_NOVO, reembedarColecao, type ColecaoReembed } from "./memoria-reembed";
import { EMBED_DIM, VECTOR_PATH } from "./memory";

type Doc = { _id: number; text?: unknown; embedding?: number[]; embeddingLocal?: number[] };

/** Uma coleção de mentira que entende só o filtro que o re-embed usa. */
function colecao(docs: Doc[]): ColecaoReembed & { docs: Doc[] } {
  const falta = (d: Doc, f: Record<string, any>) =>
    d.embeddingLocal === undefined && typeof d.text === "string" && (f._id?.$gt === undefined || d._id > f._id.$gt);
  return {
    docs,
    countDocuments: async (f) => docs.filter((d) => falta(d, f)).length,
    find: (f) => ({ sort: () => ({ limit: (n: number) => ({ toArray: async () => docs.filter((d) => falta(d, f as any)).sort((a, b) => a._id - b._id).slice(0, n) }) }) }),
    updateOne: async (f: any, m: any) => { const d = docs.find((x) => x._id === f._id && x.embeddingLocal === undefined); if (d) d.embeddingLocal = m.$set[VECTOR_PATH]; },
  };
}
const vetor = (n: number) => Array.from({ length: EMBED_DIM }, () => n);

describe("re-embed da memória L3 (vetor do Gemini → vetor do Qwen3 da casa)", () => {
  it("o filtro pega só quem não tem o campo novo e tem texto", () => {
    expect(FILTRO_SEM_VETOR_NOVO).toEqual({ embeddingLocal: { $exists: false }, text: { $type: "string" } });
  });

  it("sem `aplicar` só conta: não chama o embedder nem grava", async () => {
    const col = colecao([{ _id: 1, text: "a", embedding: [1] }, { _id: 2, text: "b", embeddingLocal: vetor(9) }]);
    const embed = vi.fn();
    expect(await reembedarColecao(col, embed, { aplicar: false })).toEqual({ faltavam: 1, feitos: 0, falhas: 0 });
    expect(embed).not.toHaveBeenCalled();
    expect(col.docs[0].embeddingLocal).toBeUndefined();
  });

  it("preenche o campo novo em lotes, como DOCUMENTO, e deixa o vetor antigo onde está", async () => {
    const col = colecao([1, 2, 3, 4, 5].map((i) => ({ _id: i, text: `t${i}`, embedding: [i] })));
    const embed = vi.fn(async (textos: string[]) => textos.map((t) => vetor(Number(t.slice(1)))));
    const r = await reembedarColecao(col, embed, { aplicar: true, lote: 2 });
    expect(r).toEqual({ faltavam: 5, feitos: 5, falhas: 0 });
    expect(embed).toHaveBeenCalledTimes(3);
    expect(embed.mock.calls[0]).toEqual([["t1", "t2"], EMBED_DIM, "documento"]);
    expect(col.docs.map((d) => d.embeddingLocal?.[0])).toEqual([1, 2, 3, 4, 5]);
    expect(col.docs.map((d) => d.embedding)).toEqual([[1], [2], [3], [4], [5]]);
    // rodar de novo não tem o que fazer
    expect(await reembedarColecao(col, embed, { aplicar: true })).toEqual({ faltavam: 0, feitos: 0, falhas: 0 });
  });

  it("um lote que falha é pulado e contado; a rodada segue e a próxima pega o que ficou", async () => {
    const col = colecao([1, 2, 3, 4].map((i) => ({ _id: i, text: `t${i}` })));
    let n = 0;
    const avisos: string[] = [];
    const embed = vi.fn(async (textos: string[]) => { if (n++ === 0) throw new Error("embed_local_http_503"); return textos.map(() => vetor(7)); });
    const r = await reembedarColecao(col, embed, { aplicar: true, lote: 2, aviso: (m) => avisos.push(m) });
    expect(r).toEqual({ faltavam: 4, feitos: 2, falhas: 2 });
    expect(avisos[0]).toContain("embed_local_http_503");
    expect(col.docs.map((d) => Boolean(d.embeddingLocal))).toEqual([false, false, true, true]);
    expect((await reembedarColecao(col, embed, { aplicar: true, lote: 2 })).feitos).toBe(2);
  });

  it("`limite` corta a rodada; documento sem texto fica de fora", async () => {
    const col = colecao([{ _id: 1, text: "a" }, { _id: 2 }, { _id: 3, text: "c" }, { _id: 4, text: "d" }]);
    const embed = vi.fn(async (textos: string[]) => textos.map(() => vetor(1)));
    expect(await reembedarColecao(col, embed, { aplicar: true, lote: 8, limite: 2 })).toEqual({ faltavam: 3, feitos: 2, falhas: 0 });
    expect(col.docs.map((d) => Boolean(d.embeddingLocal))).toEqual([true, false, true, false]);
  });
});
