import { describe, expect, it } from "vitest";
import { metricas, somar } from "./metricas";

const md = `## Por que isso importa
Redes neurais aprendem representações [1]. Ver também [2, 4] e [5-6].

\`\`\`mermaid
graph TD; A-->B
\`\`\`

| a | b |
|---|---|
| 1 | 2 |

A perda é $L = \\sum_i (y_i - \\hat y_i)^2$ e

$$\\nabla L$$

\`\`\`python
print("oi [9]")
\`\`\`

## Pratique
1. Calcule.
<details><summary>Resposta</summary>x</details>
2. Derive.
<details><summary>Resposta</summary>y</details>

## Referências
1. Goodfellow et al. (2016). [Deep Learning](https://www.deeplearningbook.org).
2. LeCun et al. (2015).
`;

describe("metricas", () => {
  it("conta seções, esquemas, tabelas, fórmulas, código, citações distintas, referências e exercícios", () => {
    const m = metricas(md);
    expect(m).toMatchObject({ secoes: 3, esquemas: 1, tabelas: 1, formulas: 2, blocosCodigo: 1, citacoes: 5, referencias: 2, exercicios: 2, links: 1 });
    expect(m.palavras).toBeGreaterThan(15);
  });
  it("texto vazio = zeros; somar soma campo a campo", () => {
    const z = metricas("");
    expect(z.palavras).toBe(0);
    expect(somar([metricas(md), metricas(md)]).esquemas).toBe(2);
  });
});
