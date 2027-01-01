import { describe, expect, it } from "vitest";
import { MAX_CAIXAS_LEGIVEIS, MAX_PONTOS, conferirDesenho, pedidoDeConserto } from "./conferirDesenho";

describe("conferir o desenho", () => {
  it("fluxograma limpo não tem ponto; o que não é fluxograma fica de fora", () => {
    expect(conferirDesenho("flowchart TD\n A[Início] --> B{Ok?}\n B -->|sim| C[Fim]\n B -->|não| A")).toEqual([]);
    expect(conferirDesenho("sequenceDiagram\n A->>B: oi")).toEqual([]); expect(conferirDesenho("")).toEqual([]);
  });
  it("aponta caixa solta, seta repetida, seta em si mesma e texto comprido, cada um uma vez", () => {
    const p = conferirDesenho(`flowchart LR\n A[Ler] --> B[Pensar]\n A --> B\n A --> B\n B --> B\n B --> B\n S[Sozinha]\n L[${"muito texto ".repeat(8)}] --> A`);
    expect(p.map((x) => x.tipo)).toEqual(["solta", "repetida", "em-si", "texto-longo"]);
    expect(p[0].texto).toBe("A caixa “Sozinha” não se liga a nenhuma outra."); expect(p[1].texto).toContain("“Ler” para “Pensar”");
  });
  it("setas com rótulos diferentes entre as mesmas caixas não são repetição; uma caixa só não é solta", () => {
    expect(conferirDesenho("flowchart TD\n A -->|sim| B\n A -->|não| B")).toEqual([]);
    expect(conferirDesenho("flowchart TD\n A[Só uma]")).toEqual([]);
  });
  it("avisa de desenho lotado e não passa do limite de pontos", () => {
    const cadeia = Array.from({ length: MAX_CAIXAS_LEGIVEIS + 2 }, (_, i) => ` N${i} --> N${i + 1}`).join("\n");
    const p = conferirDesenho(`flowchart TD\n${cadeia}`); expect(p).toHaveLength(1); expect(p[0].tipo).toBe("lotado");
    const soltas = Array.from({ length: 20 }, (_, i) => ` S${i}[s${i}]`).join("\n");
    expect(conferirDesenho(`flowchart TD\n${soltas}`)).toHaveLength(MAX_PONTOS);
  });
  it("o pedido de conserto cita o título e os pontos; sem pontos não há pedido", () => {
    const p = conferirDesenho("flowchart TD\n A --> B\n C[Solta]");
    expect(pedidoDeConserto("Ciclo da água", p)).toBe("Refaça o diagrama “Ciclo da água” corrigindo estes pontos, sem mudar o resto:\n- A caixa “Solta” não se liga a nenhuma outra.");
    expect(pedidoDeConserto("", p)).toContain("o último diagrama"); expect(pedidoDeConserto("x", [])).toBe("");
  });
});
