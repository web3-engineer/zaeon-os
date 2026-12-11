import { describe, expect, it } from "vitest";
import { consertarMermaid, embaralharQuiz, licaoDoMarkdown, normalizarQuiz, promptDaLicao } from "./didatica";

const secao = (t: string) => `## ${t}\n\n${"Frase com conteúdo de verdade sobre o tema da lição. ".repeat(12)}`;
const corpo = ["Por que isso importa", "A ideia central", "Como funciona", "Exemplo resolvido"].map(secao).join("\n\n");

describe("licaoDoMarkdown", () => {
  it("tira o diagrama e o código 'arquivo'; o trecho curto fica no texto", () => {
    const md = `${corpo}\n\n\`\`\`tsx\nconst x = 1;\n\`\`\`\n\n\`\`\`mermaid\nflowchart LR\n  A[ATP (sintase)] --> B\n\`\`\`\n\n\`\`\`tsx arquivo\nexport default () => <p>oi</p>;\n\`\`\``;
    const l = licaoDoMarkdown(md, true)!;
    expect(l.diagrama).toBe('flowchart LR\n  A["ATP (sintase)"] --> B');
    expect(l.codigo).toEqual({ lang: "tsx", fonte: "export default () => <p>oi</p>;" });
    expect(l.texto).toContain("const x = 1;");
    expect(l.texto).not.toContain("mermaid");
    expect(l.texto).not.toContain("<p>oi</p>");
  });
  it("o mesmo exemplo colado inteiro no texto vira um aviso (só fica no arquivo)", () => {
    const longo = Array.from({ length: 20 }, (_, i) => `  const linha${i} = ${i};`).join("\n");
    const outro = Array.from({ length: 20 }, (_, i) => `  outra_coisa_${i}()`).join("\n");
    const md = `${corpo}\n\n\`\`\`tsx\n${longo}\n\`\`\`\n\n\`\`\`tsx\n${outro}\n\`\`\`\n\n\`\`\`tsx arquivo\n${longo}\n  export default X;\n\`\`\``;
    const l = licaoDoMarkdown(md, true)!;
    expect(l.texto).not.toContain("linha7");
    expect(l.texto).toContain("arquivo de código ao lado");
    expect(l.texto).toContain("outra_coisa_7"); // um exemplo diferente fica
  });
  it("fora do domínio código, bloco de código fica no texto", () => {
    const md = `${corpo}\n\n\`\`\`python arquivo\nprint(1)\n\`\`\``;
    const l = licaoDoMarkdown(md, false)!;
    expect(l.codigo).toBeUndefined();
    expect(l.texto).toContain("print(1)");
  });
  it("curta, com poucas seções ou em JSON → null", () => {
    expect(licaoDoMarkdown("## A\n\ncurta", false)).toBeNull();
    expect(licaoDoMarkdown(`${secao("Uma")}\n\n${"Texto corrido sem estrutura. ".repeat(120)}\n\n${secao("Duas")}`, false)).toBeNull(); // comprida, 2 seções
  });
  it("JSON no lugar do markdown → null; # título some", () => {
    expect(licaoDoMarkdown(`{"texto":"${"x".repeat(3000)}"}`, false)).toBeNull();
    expect(licaoDoMarkdown(`# Título\n\n${corpo}`, false)!.texto.startsWith("## Por que")).toBe(true);
  });
});

describe("consertarMermaid", () => {
  it("põe aspas nos rótulos sem aspas, inclusive de seta", () => {
    expect(consertarMermaid("flowchart TD\n  A[Luz (fótons)] -->|excita: elétron| B{É ATP?}\n  B --> C(Fim, enfim)")).toBe(
      'flowchart TD\n  A["Luz (fótons)"] -->|"excita: elétron"| B{"É ATP?"}\n  B --> C("Fim, enfim")');
  });
  it("não mexe no que já tem aspas, nem em f(x) dentro delas, nem em outros diagramas", () => {
    const ok = 'flowchart LR\n  A["f(x) = 2x"] -->|"sim"| B(["estádio"])';
    expect(consertarMermaid(ok)).toBe(ok);
    expect(consertarMermaid("sequenceDiagram\n  A->>B: oi (x)")).toBe("sequenceDiagram\n  A->>B: oi (x)");
  });
});

describe("normalizarQuiz / embaralharQuiz", () => {
  const q = (o: Partial<{ pergunta: string; opcoes: string[]; certa: number; porque: string }> = {}) => ({ pergunta: "P?", opcoes: ["a", "b", "c", "d"], certa: 0, porque: "porque sim", ...o });
  it("5 perguntas válidas passam (com o porquê)", () => {
    const r = normalizarQuiz({ quiz: Array.from({ length: 5 }, () => q()) })!;
    expect(r).toHaveLength(5);
    expect(r[0].porque).toBe("porque sim");
  });
  it("4 perguntas, certa fora, opções repetidas → null", () => {
    expect(normalizarQuiz({ quiz: Array.from({ length: 4 }, () => q()) })).toBeNull();
    expect(normalizarQuiz({ quiz: [...Array.from({ length: 4 }, () => q()), q({ certa: 4 })] })).toBeNull();
    expect(normalizarQuiz({ quiz: [...Array.from({ length: 4 }, () => q()), q({ opcoes: ["a", "A", "c", "d"] })] })).toBeNull();
  });
  it("embaralhar leva a certa junto", () => {
    let i = 0;
    const r = embaralharQuiz([q({ certa: 2 })], () => [0.1, 0.5, 0.9][i++ % 3]);
    expect(r[0].opcoes[r[0].certa]).toBe("c");
    expect([...r[0].opcoes].sort()).toEqual(["a", "b", "c", "d"]);
  });
});

it("o prompt da lição pede a estrutura de professor e o bloco 'arquivo' só com código", () => {
  expect(promptDaLicao("DOMINIO", true)).toMatch(/Exemplo resolvido[\s\S]*```tsx arquivo/);
  expect(promptDaLicao("DOMINIO", false)).not.toContain("arquivo");
});
