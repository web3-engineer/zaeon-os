import { describe, expect, it } from "vitest";
import type { Paper } from "@/lib/scholar/types";
import { buscarFontes, citadasNoTexto, fontesDosArtigos, fontesNoPedido, secaoDeReferencias, semReferenciasDoModelo, termosDaBusca } from "./referencias";

const p = (o: Partial<Paper>): Paper => ({ id: o.title ?? "x", title: "T", authors: ["A"], openAccess: false, sources: [], ...o });

describe("fontesDosArtigos", () => {
  it("só com título e autor; as mais citadas primeiro (resumo desempata); sem título repetido; numera de 1", () => {
    const f = fontesDosArtigos([
      p({ title: "Sem autor", authors: [] }),
      p({ title: "Pouco citado", citationCount: 1, abstract: "r" }),
      p({ title: "Muito citado", citationCount: 900, abstract: "r", doi: "10.1/x" }),
      p({ title: "muito citado", citationCount: 5 }),
      p({ title: "Sem resumo", citationCount: 5000, arxivId: "1706.03762" }),
    ]);
    // laboratório dez/2026: o clássico muito citado (sem resumo) não pode perder para o artigo periférico com resumo
    expect(f.map((x) => [x.n, x.titulo])).toEqual([[1, "Muito citado"], [2, "Sem resumo"], [3, "Pouco citado"]]);
    expect(f[1]!.url).toBe("https://arxiv.org/abs/1706.03762");
  });
  it("com os termos da busca, o que não fala do assunto sai (\"Estudos de caso em química\" num estudo de Deep Learning)", () => {
    const termos = termosDaBusca("Arquiteturas Clássicas", "Deep Learning", "classic neural network architectures CNN RNN transformer");
    const f = fontesDosArtigos([
      p({ title: "Estudos de caso em química", citationCount: 400, abstract: "ensino de química por casos" }),
      p({ title: "Deep learning", authors: ["LeCun"], citationCount: 70000 }),
      p({ title: "Attention is all you need", citationCount: 90000, abstract: "The dominant sequence transduction models are based on recurrent or convolutional neural networks" }),
      p({ title: "Arquitetura de redes convolucionais para imagens", citationCount: 3 }),
    ], 10, termos);
    expect(f.map((x) => x.titulo)).toEqual(["Attention is all you need", "Deep learning", "Arquitetura de redes convolucionais para imagens"]);
  });
});

describe("fontesDosArtigos — o filtro de assunto não aceita uma palavra solta no resumo", () => {
  it("passa: termo no título, ou 2 termos no título/resumo com 1 do tema; sai: 1 palavra comum só no resumo", () => {
    const termos = termosDaBusca("Definição do Problema", "Deep Learning", "problem formulation deep learning");
    const tema = termosDaBusca("Deep Learning");
    const f = fontesDosArtigos([
      p({ title: "Estudos de caso em química", citationCount: 400, abstract: "resolução de problemas no ensino" }),
      p({ title: "Formulating problems for neural nets", citationCount: 10 }),
      p({ title: "A survey", citationCount: 50, abstract: "We review deep architectures and problem settings" }),
      p({ title: "Another survey", citationCount: 60, abstract: "problem settings and formulation" }),
    ], 10, termos, tema);
    expect(f.map((x) => x.titulo)).toEqual(["A survey", "Formulating problems for neural nets"]);
  });
});

describe("termosDaBusca", () => {
  it("palavras de assunto, sem acento e sem as vazias, cortadas no radical (plural = singular)", () => {
    const t = termosDaBusca("Introdução: Arquiteturas Clássicas", "Deep Learning", "neural networks");
    expect([...t].sort()).toEqual(["arquit", "classi", "deep", "learni", "networ", "neural"]);
  });
});

describe("buscarFontes", () => {
  it("busca em inglês primeiro (a consulta do modelo), depois a lição em português, e filtra pelo assunto", async () => {
    const vistas: string[][] = [];
    const f = await buscarFontes("Backpropagation e Otimização", "Deep Learning", "codigo", {
      consulta: async () => "backpropagation gradient descent optimization neural networks",
      classicos: async () => [],
      retrieve: async (qs: string[]) => { vistas.push(qs); return { papers: [p({ title: "Learning representations by back-propagating errors", citationCount: 30000 }), p({ title: "Estudos de caso em química", citationCount: 400 })] }; },
    });
    expect(vistas[0]).toEqual(["backpropagation gradient descent optimization neural networks", "Backpropagation e Otimização Deep Learning", "Deep Learning"]);
    expect(f.map((x) => x.titulo)).toEqual(["Learning representations by back-propagating errors"]);
  });
  it("os CLÁSSICOS (mais citados, pela consulta em inglês) entram junto e vão para a frente; retratado nunca entra", async () => {
    const pedidos: string[] = [];
    const f = await buscarFontes("Backpropagation", "Deep Learning", "codigo", {
      consulta: async () => "backpropagation neural networks",
      classicos: async (q: string) => { pedidos.push(q); return [p({ title: "Learning representations by back-propagating errors", citationCount: 30000 }), p({ title: "Retracted: backpropagation for everything", citationCount: 99999 })]; },
      retrieve: async () => ({ papers: [p({ title: "A backpropagation variant", citationCount: 4 })] }),
    });
    expect(pedidos).toEqual(["backpropagation neural networks"]);
    expect(f.map((x) => x.titulo)).toEqual(["Learning representations by back-propagating errors", "A backpropagation variant"]);
  });
  it("sem a consulta em inglês (modelo caiu) segue com o português; nunca lança", async () => {
    const f = await buscarFontes("Lição", "Tema", undefined, { consulta: async () => { throw new Error("x"); }, retrieve: async () => { throw new Error("y"); } });
    expect(f).toEqual([]);
  });
});

describe("citações", () => {
  it("lê [2], [1, 4] e [3-5], só dentro da lista", () => {
    expect([...citadasNoTexto("a [2] b [1, 4] c [3-5] d [12] e [0]", 5)].sort()).toEqual([1, 2, 3, 4, 5]);
  });
  it("o pedido lista as fontes com autor, ano e resumo", () => {
    const t = fontesNoPedido([{ n: 1, titulo: "Attention", autores: ["V", "S", "P", "U"], ano: 2017, resumo: "transformer" }]);
    expect(t).toContain("[1] V, S, P et al. (2017). Attention.");
    expect(t).toContain("Resumo: transformer");
    expect(fontesNoPedido([])).toBe("");
  });
  it("Referências = as citadas na numeração do texto; Para ir além = as outras", () => {
    const fontes = [1, 2, 3].map((n) => ({ n, titulo: `T${n}`, autores: [`A${n}`], ano: 2000 + n }));
    const s = secaoDeReferencias("como em [3]", fontes);
    expect(s).toBe("## Referências\n\n3. A3 (2003). **T3**.\n\n## Para ir além\n\n- A1 (2001). **T1**.\n- A2 (2002). **T2**.");
    expect(secaoDeReferencias("x", [])).toBe("");
  });
  it("tira a lista de referências que o modelo escreveu, mesmo no meio", () => {
    expect(semReferenciasDoModelo("## A\n\ntexto\n\n## Referências\n\n1. falsa\n\n## Pratique\n\nexercício")).toBe("## A\n\ntexto\n\n## Pratique\n\nexercício");
    expect(semReferenciasDoModelo("## A\n\ntexto\n\n## Bibliografia\n\n- falsa")).toBe("## A\n\ntexto");
  });
});
