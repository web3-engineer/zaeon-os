import { describe, expect, it } from "vitest";
import { avaliarLicao, consertarMermaid, diagramaValido, embaralharQuiz, licaoDoMarkdown, nomeDoArquivoDaLicao, normalizarQuiz, promptDaLicao, recadoDasFaltas } from "./didatica";

const secao = (t: string) => `## ${t}\n\n${"Frase com conteúdo de verdade sobre o tema da lição. ".repeat(12)}`;
const corpo = ["Por que isso importa", "A ideia central", "Como funciona", "Exemplo resolvido"].map(secao).join("\n\n");

describe("licaoDoMarkdown", () => {
  it("o desenho fica DENTRO do texto (consertado); o código 'arquivo' sai; o trecho curto fica", () => {
    const md = `${corpo}\n\n\`\`\`tsx\nconst x = 1;\n\`\`\`\n\n\`\`\`mermaid\nflowchart LR\n  A[ATP (sintase)] --> B\n\`\`\`\n\n\`\`\`tsx arquivo\nexport default () => <p>oi</p>;\n\`\`\``;
    const l = licaoDoMarkdown(md, true)!;
    expect(l.diagrama).toBe('flowchart LR\n  A["ATP (sintase)"] --> B');
    expect(l.codigo).toEqual({ lang: "tsx", fonte: "export default () => <p>oi</p>;" });
    expect(l.texto).toContain("const x = 1;");
    expect(l.texto).toContain('```mermaid\nflowchart LR\n  A["ATP (sintase)"] --> B\n```');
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
  it("nó solto só com aspas (sem id) ganha id, e o mesmo rótulo vira o mesmo nó (laboratório, dez/2026)", () => {
    const d = 'flowchart LR\n    "Fundamento" -->|"Entender conceitos"| "Prova de conceito"\n    "Prova de conceito" -->|"Validar"| "Produto"';
    const r = consertarMermaid(d);
    expect(r).toBe('flowchart LR\n    n1["Fundamento"] -->|"Entender conceitos"| n2["Prova de conceito"]\n    n2["Prova de conceito"] -->|"Validar"| n3["Produto"]');
    expect(diagramaValido(r)).toBe(true);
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
  it("guarda o trecho depois do qual a pergunta entra; sem ele a pergunta continua valendo", () => {
    const r = normalizarQuiz({ quiz: [{ ...q(), trecho: " a soma dos pesos " }, ...Array.from({ length: 4 }, () => q())] })!;
    expect(r.map((x) => x.trecho)).toEqual(["a soma dos pesos", undefined, undefined, undefined, undefined]);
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

describe("o método: avaliarLicao", () => {
  // parágrafos de uns 65 palavras (5 frases), como o método pede
  const par = (n: number) => Array.from({ length: n / 5 }, () => "Explicação corrida, em frases de professor, sobre como a coisa funciona de verdade. ".repeat(5).trim()).join("\n\n");
  const boa = `## Por que isso importa\n\n${par(20)}\n\n## A ideia central\n\n${par(35)}\n\n## Como funciona, passo a passo\n\n${par(35)}\n\n` +
    "```mermaid\nflowchart LR\n  A[\"Entrada\"] --> B[\"Saída\"]\n```\n\n" + `## Exemplo resolvido\n\n${par(20)}\n\n## Resumo\n\n- um\n- dois\n\n## Pratique\n\nQuanto dá? E por quê? E se mudar? E depois?`;
  it("lição com explicação, desenho dentro e exemplo passa", () => {
    expect(avaliarLicao(boa)).toEqual([]);
  });
  it("com fontes: precisa citar 3 diferentes e ter a seção da literatura (a introdução não precisa dela)", () => {
    expect(avaliarLicao(boa, { fontes: 5 })).toEqual(["sem_citacao", "sem_literatura"]);
    const citada = boa.replace("## Resumo", "## O que a literatura diz\n\nComo mostram [1] e [2-3], o efeito existe.\n\n## Resumo");
    expect(avaliarLicao(citada, { fontes: 5 })).toEqual([]);
    expect(avaliarLicao(boa.replace("## Resumo", "Visto em [1, 2] e [3].\n\n## Resumo"), { fontes: 5, introducao: true })).toEqual([]);
    // a busca achou só 2: basta citar as 2; número fora da lista não conta
    expect(avaliarLicao(citada.replace("[2-3]", "[9]"), { fontes: 2 })).toEqual(["sem_citacao"]);
  });
  it("sem desenho, sem exemplo e curta: diz cada falta", () => {
    expect(avaliarLicao(`## A ideia central\n\n${par(10)}`)).toEqual(["curta", "sem_desenho", "sem_exemplo"]);
  });
  it("só lista e pergunta (pouca explicação) é recusada", () => {
    const lista = Array.from({ length: 120 }, (_, i) => `- item ${i} com algumas palavras soltas aqui`).join("\n");
    expect(avaliarLicao(boa.replace(par(35), lista).replace(par(35), lista))).toContain("pouca_explicacao");
  });
  it("perguntas ao leitor antes da explicação são recusadas; as do Pratique não contam", () => {
    expect(avaliarLicao(boa.replace("## Por que isso importa\n\n", "## Por que isso importa\n\nO que é? Para que serve? Quem usa? Você sabe? "))).toContain("pergunta_cedo");
    expect(avaliarLicao(boa)).not.toContain("pergunta_cedo");
  });
  it("vários parágrafos enormes não cabem em card e voltam para dividir; um ou dois passam", () => {
    const grande = "palavra ".repeat(180).trim();
    expect(avaliarLicao(`${boa}\n\n${grande}\n\n${grande}`)).toEqual([]);
    expect(avaliarLicao(boa.replace("## Resumo", `${grande}\n\n${grande}\n\n${grande}\n\n## Resumo`))).toEqual(["paragrafo_longo"]);
    expect(recadoDasFaltas(["paragrafo_longo"])).toContain("sem cortar conteúdo");
  });
  it("o recado diz o que faltou", () => {
    expect(recadoDasFaltas(["sem_desenho"])).toContain("mermaid");
    expect(recadoDasFaltas(["curta", "sem_exemplo"])).toContain("Exemplo resolvido");
  });
});

describe("diagramaValido", () => {
  it("fluxo com seta e rótulos fechados abre", () => {
    expect(diagramaValido('flowchart LR\n  A["x (y)"] --> B["z"]')).toBe(true);
  });
  it("vazio, sem seta, colchete aberto, aspas ímpares ou tipo estranho não abrem", () => {
    expect(diagramaValido("flowchart LR")).toBe(false);
    expect(diagramaValido('flowchart LR\n  A["x"]')).toBe(false);
    expect(diagramaValido('flowchart LR\n  A["x" --> B')).toBe(false);
    expect(diagramaValido('flowchart LR\n  A["x] --> B')).toBe(false);
    expect(diagramaValido("desenho\n  A --> B")).toBe(false);
  });
  it("o desenho quebrado sai da lição em vez de virar erro na tela", () => {
    const l = licaoDoMarkdown(`${corpo}\n\n\`\`\`mermaid\nflowchart LR\n  A["x --> B\n\`\`\``, false)!;
    expect(l.diagrama).toBeUndefined();
    expect(l.texto).not.toContain("mermaid");
  });
});

describe("nomeDoArquivoDaLicao", () => {
  it("leva o título da lição (nada de Diagrama.diagrama)", () => {
    expect(nomeDoArquivoDaLicao("O que é um sensor")).toBe("O que é um sensor.md");
    expect(nomeDoArquivoDaLicao("Leitura/escrita\nI2C.", "Quiz")).toBe("Quiz — Leitura escrita I2C.md");
    expect(nomeDoArquivoDaLicao("", "Exemplo", ".tsx")).toBe("Exemplo — Lição.tsx");
    expect(nomeDoArquivoDaLicao("x".repeat(300)).length).toBe(103);
  });
});
