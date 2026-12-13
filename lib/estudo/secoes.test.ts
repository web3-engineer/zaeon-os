import { describe, expect, it } from "vitest";
import { secoesDoMarkdown } from "./secoes";
import { rascunhoDaDuvida } from "./artefatos";

describe("secoesDoMarkdown", () => {
  it("corta nos ## e guarda o título limpo", () => {
    const s = secoesDoMarkdown("Abertura.\n\n## **Perceptron**\nUm neurônio.\n\n## Backprop ##\nA regra da cadeia.");
    expect(s.map((x) => x.titulo)).toEqual([null, "Perceptron", "Backprop"]);
    expect(s[1]!.texto).toBe("## **Perceptron**\nUm neurônio.");
  });
  it("não corta dentro de bloco de código", () => {
    const s = secoesDoMarkdown("## Código\n```py\n## não é título\nx = 1\n```\nfim");
    expect(s).toHaveLength(1);
    expect(s[0]!.texto).toContain("## não é título");
  });
  it("sem ## é uma parte só; ### não corta", () => {
    expect(secoesDoMarkdown("texto\n### sub\nmais")).toEqual([{ titulo: null, texto: "texto\n### sub\nmais" }]);
    expect(secoesDoMarkdown("   \n")).toEqual([]);
  });
});

describe("rascunhoDaDuvida", () => {
  it("começa a pergunta pelo assunto", () => {
    expect(rascunhoDaDuvida("  Gradiente   descendente ")).toBe("Sobre “Gradiente descendente”: ");
    expect(rascunhoDaDuvida("")).toBe("");
  });
});
