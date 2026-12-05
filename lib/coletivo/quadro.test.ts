import { describe, expect, it, vi } from "vitest";
import { linksDeBusca, quadroDoTema, sanearQuadro, type DbQuadro } from "./quadro";

const RESUMO = { tipo: "resumo", titulo: "O que é", texto: "Limite é para onde a função vai.", largura: 3 };

describe("sanearQuadro", () => {
  it("sem resumo não há quadro", () => {
    expect(sanearQuadro({ blocos: [{ tipo: "exemplo", titulo: "x", texto: "y" }] })).toBeNull();
    expect(sanearQuadro({})).toBeNull();
  });
  it("tipo desconhecido sai; largura fora de 1..3 vira 1", () => {
    const b = sanearQuadro({ blocos: [RESUMO, { tipo: "script", texto: "x" }, { tipo: "exemplo", titulo: "e", texto: "t", largura: 7 }] })!;
    expect(b.map((x) => x.tipo)).toEqual(["resumo", "exemplo"]);
    expect(b[1].largura).toBe(1);
  });
  it("URL inventada some do texto", () => {
    const b = sanearQuadro({ blocos: [{ ...RESUMO, texto: "veja http://evil.example/x e www.mal.com ok" }] })!;
    expect(b[0].texto).not.toMatch(/evil|mal\.com|http/);
    expect(b[0].texto).toContain("ok");
  });
  it("mapa só se for mindmap; exercício precisa de pergunta e resposta", () => {
    const b = sanearQuadro({ blocos: [RESUMO,
      { tipo: "mapa", titulo: "m", mermaid: "graph TD; a-->b" },
      { tipo: "mapa", titulo: "m2", mermaid: "mindmap\n  root((Limites))" },
      { tipo: "exercicio", titulo: "e", pergunta: "p?" },
    ] })!;
    expect(b.map((x) => x.titulo)).toEqual(["O que é", "m2"]);
  });
});

describe("linksDeBusca", () => {
  it("só links de BUSCA, com o termo codificado", () => {
    expect(linksDeBusca(["limite & derivada"])).toEqual([
      { rotulo: "Vídeos: limite & derivada", url: "https://www.youtube.com/results?search_query=limite%20%26%20derivada" },
      { rotulo: "Livros: limite & derivada", url: "https://www.google.com/search?tbm=bks&q=limite%20%26%20derivada" },
    ]);
  });
});

describe("quadroDoTema", () => {
  const e = { topicSlug: "calculo", nodeId: "n1", topico: "Cálculo", tema: "Limites", resumo: "r", prereqs: [] };
  const fakeDb = () => {
    const linhas = new Map<string, unknown>();
    const db: DbQuadro = {
      quadroTema: {
        findUnique: vi.fn(async ({ where }) => { const v = linhas.get(where.topicSlug_nodeId.nodeId); return v ? { blocos: v } : null; }),
        create: vi.fn(async ({ data }) => { linhas.set(data.nodeId, data.blocos); return data; }),
      },
    };
    return db;
  };
  it("gera uma vez e depois vem do cache", async () => {
    const db = fakeDb();
    const gen = vi.fn(async () => ({ blocos: [RESUMO] })) as any;
    expect((await quadroDoTema(db, e, gen))![0].tipo).toBe("resumo");
    expect((await quadroDoTema(db, e, gen))![0].tipo).toBe("resumo");
    expect(gen).toHaveBeenCalledTimes(1);
  });
  it("modelo falhou → null e nada salvo", async () => {
    const db = fakeDb();
    expect(await quadroDoTema(db, e, vi.fn(async () => ({ blocos: [] })) as any)).toBeNull();
    expect(db.quadroTema.create).not.toHaveBeenCalled();
  });
});
