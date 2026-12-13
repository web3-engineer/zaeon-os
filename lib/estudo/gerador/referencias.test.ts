import { describe, expect, it } from "vitest";
import type { Paper } from "@/lib/scholar/types";
import { citadasNoTexto, fontesDosArtigos, fontesNoPedido, secaoDeReferencias, semReferenciasDoModelo } from "./referencias";

const p = (o: Partial<Paper>): Paper => ({ id: o.title ?? "x", title: "T", authors: ["A"], openAccess: false, sources: [], ...o });

describe("fontesDosArtigos", () => {
  it("só com título e autor; com resumo e mais citadas primeiro; sem título repetido; numera de 1", () => {
    const f = fontesDosArtigos([
      p({ title: "Sem autor", authors: [] }),
      p({ title: "Pouco citado", citationCount: 1, abstract: "r" }),
      p({ title: "Muito citado", citationCount: 900, abstract: "r", doi: "10.1/x" }),
      p({ title: "muito citado", citationCount: 5 }),
      p({ title: "Sem resumo", citationCount: 5000, arxivId: "1706.03762" }),
    ]);
    expect(f.map((x) => [x.n, x.titulo])).toEqual([[1, "Muito citado"], [2, "Pouco citado"], [3, "Sem resumo"]]);
    expect(f[2]!.url).toBe("https://arxiv.org/abs/1706.03762");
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
