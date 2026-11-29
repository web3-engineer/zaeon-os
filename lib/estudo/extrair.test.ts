import { describe, expect, it } from "vitest";
import { arquivosDoTexto, pedeSalvar } from "./extrair";

const MERMAID = "```mermaid\ngraph TD\n  A[Início] --> B[Fim]\n```";
const PY = "```python\n# soma dois números\ndef soma(a, b):\n    return a + b\n```";
const lorem = (n: number) => "palavra ".repeat(Math.ceil(n / 8)).slice(0, n);

describe("arquivosDoTexto", () => {
  it("1 mermaid + 1 python + 300 caracteres de texto → 2 arquivos (sem texto)", () => {
    const r = arquivosDoTexto(`${MERMAID}\n\n${PY}\n\n${lorem(300)}`, "explica");
    expect(r.map((x) => x.tipo)).toEqual(["diagrama", "codigo"]);
    expect(r[0].conteudo).toBe(MERMAID);
    expect(r[0].nome).toBe("a-inicio-b-fim.diagrama");
    expect(r[1].nome).toBe("soma-dois-numeros.py");
    expect(r[1].lang).toBe("python");
    expect(r[1].hash).toMatch(/^[0-9a-f]{40}$/);
  });
  it("700 caracteres com ## Título → 3 arquivos", () => {
    const r = arquivosDoTexto(`${MERMAID}\n\n${PY}\n\n## Árvores Binárias\n${lorem(700)}`, "explica");
    expect(r.map((x) => x.tipo)).toEqual(["diagrama", "codigo", "texto"]);
    expect(r[2].nome).toBe("arvores-binarias.md");
  });
  it("pedido 'salva isso' com 100 caracteres inclui o texto", () => {
    const r = arquivosDoTexto(lorem(100), "Salva isso, por favor");
    expect(r).toHaveLength(1);
    expect(r[0].tipo).toBe("texto");
  });
  it("sem pedido e curto, nada", () => { expect(arquivosDoTexto(lorem(100), "oi")).toEqual([]); });
  it("bloco ``` sem linguagem não vira arquivo", () => {
    expect(arquivosDoTexto("```\nalgo solto\n```", "oi")).toEqual([]);
  });
  it("bloco ``` sem linguagem fica no texto salvo (não some do .md)", () => {
    const r = arquivosDoTexto("## Saída\n\nRodando dá:\n\n```\n$ 42\n```\n\nfim", "salva isso");
    expect(r).toHaveLength(1);
    expect(r[0].tipo).toBe("texto");
    expect(r[0].conteudo).toContain("```\n$ 42\n```");
  });
  it("código sem comentário → codigo.<ext>; lang desconhecida → txt", () => {
    expect(arquivosDoTexto("```rust\nfn main(){}\n```", "")[0].nome).toBe("codigo.rs");
    expect(arquivosDoTexto("```zig\nx\n```", "")[0].nome).toBe("codigo.txt");
  });
});

describe("pedeSalvar", () => {
  it.each(["salve isso", "Guarda isso", "faça um resumo", "FAZ UM RESUMO", "resume isso"])("%s", (p) => expect(pedeSalvar(p)).toBe(true));
  it("não pede", () => expect(pedeSalvar("o que é um grafo?")).toBe(false));
  it.each(["como salvar um arquivo em Python?", "aguarde um pouco", "salve a rainha", "guarde segredo", "o resumo isso aqui", "resumes isso"])("não pede dentro de palavras: %s", (p) => expect(pedeSalvar(p)).toBe(false));
  it.each(["salva isso", "Salve isso!", "guarde isso.", "ok, faz um resumo", "resume isso pra mim"])("frase inteira: %s", (p) => expect(pedeSalvar(p)).toBe(true));
  it("como salvar um arquivo em python? não grava a resposta curta", () => expect(arquivosDoTexto("Use open(...).", "como salvar um arquivo em Python?")).toEqual([]));
});
