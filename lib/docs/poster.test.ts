import { describe, expect, it } from "vitest";
import { blocosDoPoster, posterLatex } from "./poster";

const MD = ["# Derivadas", "", "## 1. A ideia", "", "### 1.1 Inclinação", "", "A derivada mede a inclinação em um ponto.", "", "**Pergunta:** quanto vale?", "", "- [x] 2x", "- [ ] x", "", "Segundo parágrafo com 50% de $x^2$.", "", "## 2. Regras", "", "a ".repeat(600).trim(), "", "Não cabe.", "", "## 3. Vazia", "", "### só subtítulo"].join("\n");

describe("pôster em LaTeX", () => {
  it("cada seção vira um bloco, sem perguntas nem subtítulos, cortado em parágrafos inteiros", () => {
    const b = blocosDoPoster(MD);
    expect(b.map((x) => x.titulo)).toEqual(["1. A ideia", "2. Regras"]);
    expect(b[0].md).toBe("A derivada mede a inclinação em um ponto.\n\nSegundo parágrafo com 50% de $x^2$.");
    expect(b[1].md.endsWith("…")).toBe(true);
    expect(b[1].md).not.toContain("Não cabe");
    expect(b[1].md.length).toBeLessThanOrEqual(701);
  });
  it("monta um A0 em colunas, com o título do Markdown e o texto escapado", () => {
    const t = posterLatex(MD, { autor: "Ana & Bia", colunas: 9 });
    expect(t).toContain("a0paper,portrait");
    expect(t).toContain("\\begin{multicols}{4}");
    expect(t).toContain("\\bfseries Derivadas\\par");
    expect(t).toContain("Ana \\& Bia");
    expect(t).toContain("\\bloco{1. A ideia}");
    expect(t).toContain("50\\% de");
    expect(t.trimEnd().endsWith("\\end{document}")).toBe(true);
  });
  it("sem seções, ainda devolve um documento válido", () => {
    const t = posterLatex("texto solto");
    expect(t).toContain("\\bfseries Pôster\\par");
    expect(t).toContain("\\end{multicols}");
  });
});
