import { describe, expect, it } from "vitest";
import { MAX_FONTES_EM_PAUSA, alternarPausa, lerFontesEmPausa, pausadasNoArmazem, semPausadas, soAsQueExistem } from "./fontesEmPausa";
import { _zerarDisjuntor, baseParaTurno } from "./turno";

const armazem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe("fontes em pausa", () => {
  it("valida o que vem de fora: só ids curtos, sem repetição, com teto", () => {
    expect(lerFontesEmPausa(["a1", "a1", 7, null, "com espaço", "x".repeat(65), "b_2-c"])).toEqual(["a1", "b_2-c"]);
    expect(lerFontesEmPausa("a1")).toEqual([]); expect(lerFontesEmPausa(undefined)).toEqual([]);
    expect(lerFontesEmPausa(Array.from({ length: 80 }, (_, i) => `d${i}`))).toHaveLength(MAX_FONTES_EM_PAUSA);
  });
  it("pausar e tirar da pausa grava no armazém; armazém estragado vira lista vazia", () => {
    const a = armazem();
    expect(alternarPausa(a, "d1")).toEqual(["d1"]); expect(alternarPausa(a, "d2")).toEqual(["d1", "d2"]);
    expect(alternarPausa(a, "d1")).toEqual(["d2"]); expect(pausadasNoArmazem(a)).toEqual(["d2"]);
    a.setItem("zaeon:rag:fontes-em-pausa", "{quebrado"); expect(pausadasNoArmazem(a)).toEqual([]);
  });
  it("tira os itens em pausa e esquece os ids de documentos que já não existem", () => {
    const ts = [{ documentoId: "d1", n: 1 }, { documentoId: "d2", n: 2 }, { documentoId: "d1", n: 3 }];
    expect(semPausadas(ts, ["d1"], (t) => t.documentoId).map((t) => t.n)).toEqual([2]);
    expect(semPausadas(ts, [], (t) => t.documentoId)).toHaveLength(3); expect(semPausadas(ts, undefined, (t) => t.documentoId)).toHaveLength(3);
    expect(soAsQueExistem(["d1", "sumiu"], ["d1", "d2"])).toEqual(["d1"]);
  });
  it("a base do turno não entrega trecho de documento em pausa; todos em pausa = sem trecho", async () => {
    _zerarDisjuntor();
    const linha = (id: string, doc: string) => ({ id, documento_id: doc, titulo: doc, texto: `texto de ${doc}`, pagina_ini: 1, pagina_fim: 1, score: 1, similaridade: 0.9, por_texto: true, dono_ids: ["u1"], turma_ids: [] });
    const tx = { query: async (sql: string) => ({ rows: /SET LOCAL|BEGIN|COMMIT|ROLLBACK/i.test(sql) ? [] : [linha("t1", "d1"), linha("t2", "d2")] }) };
    const deps = {
      prisma: { turmaMembro: { findMany: async () => [] } } as never,
      busca: () => ({ db: { query: tx.query, connect: async () => ({ ...tx, release: () => undefined }) } as never, embed: async () => [[0.1, 0.2]], contar: async () => ({ pessoais: 2, deTurma: 0 }) }) as never,
    };
    const livre = await baseParaTurno({ userId: "u1", pergunta: "o que diz o texto" }, deps);
    expect(livre.status).toBe("ok"); expect(livre.trechos.map((t) => t.documentoId)).toEqual(["d1", "d2"]);
    const umaPausa = await baseParaTurno({ userId: "u1", pergunta: "o que diz o texto", semDocumentos: ["d1"] }, deps);
    expect(umaPausa.trechos.map((t) => t.documentoId)).toEqual(["d2"]);
    const todas = await baseParaTurno({ userId: "u1", pergunta: "o que diz o texto", semDocumentos: ["d1", "d2"] }, deps);
    expect(todas).toEqual({ status: "sem_trecho", trechos: [] });
  });
});
