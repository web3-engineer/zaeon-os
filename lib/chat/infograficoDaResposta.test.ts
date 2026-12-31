// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { infograficoDaResposta, infograficoEmSvg, MAX_NUMEROS, MAX_PONTOS } from "./infograficoDaResposta";

const RESPOSTA = `## Energia solar no Brasil

A capacidade instalada passou de **37 GW** em 2023. Cerca de 70% vem de telhados e pequenos terrenos.

- **Custo**: o preço dos painéis caiu 80% em dez anos.
- **Clima**: o país recebe sol forte o ano inteiro.
- **Rede**: falta linha de transmissão no Nordeste.

\`\`\`py
x = 99 %
\`\`\`
O investimento somou R$ 59 bilhões no período.`;

describe("infográfico de uma resposta", () => {
  it("tira o título, os números com a frase deles e os tópicos, sem olhar código", () => {
    const d = infograficoDaResposta(RESPOSTA)!;
    expect(d.titulo).toBe("Energia solar no Brasil");
    expect(d.numeros).toEqual([
      { valor: "37 GW", frase: "A capacidade instalada passou de 37 GW em 2023." },
      { valor: "70%", frase: "Cerca de 70% vem de telhados e pequenos terrenos." },
      { valor: "80%", frase: "Custo: o preço dos painéis caiu 80% em dez anos." },
      { valor: "R$ 59 bilhões", frase: "O investimento somou R$ 59 bilhões no período." },
    ]);
    expect(d.pontos).toEqual(["Custo: o preço dos painéis caiu 80% em dez anos", "Clima: o país recebe sol forte o ano inteiro", "Rede: falta linha de transmissão no Nordeste"]);
  });
  it("resposta sem número nem tópico não rende; ano solto e numeração de lista não contam como número", () => {
    expect(infograficoDaResposta("A mitose divide uma célula em duas. Depois vem a citocinese.")).toBeNull();
    expect(infograficoDaResposta("Em 2024 houve 3 mudanças.\n\n1. Primeiro passo do processo\n2. Segundo passo do processo")).toBeNull();
    expect(infograficoDaResposta("")).toBeNull();
  });
  it("só tópicos também rende; o título cai para o da conversa; há teto de números e de tópicos", () => {
    const d = infograficoDaResposta("- Planejar a semana com calma\n- Estudar todo dia um pouco\n- Rever no domingo o que ficou\n- Dormir bem antes da prova\n- Fazer provas antigas\n- Sexto item que não cabe", "Como estudar")!;
    expect(d.titulo).toBe("Como estudar"); expect(d.numeros).toEqual([]); expect(d.pontos).toHaveLength(MAX_PONTOS); expect(d.pontos[0]).toBe("Planejar a semana com calma");
    const muitos = infograficoDaResposta("Foram 10 km. Depois 20 kg. Então 30%. Mais 40 anos. E 50 dias. Por fim 60 horas.")!;
    expect(muitos.numeros).toHaveLength(MAX_NUMEROS); expect(muitos.numeros.map((n) => n.valor)).toEqual(["10 km", "20 kg", "30%", "40 anos"]);
  });
  it("o SVG é bem formado, escapa o texto e a altura acompanha o conteúdo", () => {
    const svg = infograficoEmSvg({ titulo: 'A & B <script>"x"', numeros: [{ valor: "5%", frase: "Subiu 5% <b>" }], pontos: ["Um & dois"] }, { data: "31/12/2026" });
    expect(svg.startsWith("<svg ")).toBe(true); expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg).not.toContain("<script>"); expect(svg).toContain("A &amp; B &lt;script&gt;"); expect(svg).toContain("Subiu 5% &lt;b&gt;"); expect(svg).toContain("em 31/12/2026");
    const curto = Number(/height="(\d+)"/.exec(svg)![1]), longo = Number(/height="(\d+)"/.exec(infograficoEmSvg(infograficoDaResposta(RESPOSTA)!))![1]);
    expect(longo).toBeGreaterThan(curto);
    const doc = new DOMParser().parseFromString(infograficoEmSvg(infograficoDaResposta(RESPOSTA)!), "image/svg+xml");
    expect(doc.querySelector("parsererror")).toBeNull(); expect(doc.querySelectorAll("rect").length).toBe(5);
  });
});
