import { describe, expect, it } from "vitest";
import { MARCA_DO_PLANO, MAX_LETRAS_PASSO, MAX_PASSOS, lerPlanoEditado, pedidoComPlano, planoEmTexto, planoMudou, semPlano } from "./planoEditado";

describe("plano editado pela pessoa", () => {
  it("lê um passo por linha, tirando numeração, marcador, linha vazia e repetido seguido", () => {
    expect(lerPlanoEditado("1. Buscar artigos\n\n  2) Ler os dois melhores\n- comparar\n• comparar\n* Responder   em tabela ")).toEqual(["Buscar artigos", "Ler os dois melhores", "comparar", "Responder em tabela"]);
    expect(lerPlanoEditado("")).toEqual([]); expect(lerPlanoEditado("   \n \n")).toEqual([]);
    expect(lerPlanoEditado("2020 foi o ano base")).toEqual(["2020 foi o ano base"]);
  });
  it("corta no número de passos e no tamanho de cada um", () => {
    const muitos = lerPlanoEditado(Array.from({ length: 30 }, (_, i) => `passo ${i}`).join("\n"));
    expect(muitos.length).toBe(MAX_PASSOS); expect(muitos[MAX_PASSOS - 1]).toBe(`passo ${MAX_PASSOS - 1}`);
    expect(lerPlanoEditado("x".repeat(900))[0]!.length).toBe(MAX_LETRAS_PASSO);
  });
  it("põe o plano embaixo do pedido, numerado; pôr de novo troca em vez de empilhar", () => {
    const um = pedidoComPlano("Compare café e chá.", ["Buscar estudos", "Responder em tabela"]);
    expect(um).toBe(`Compare café e chá.\n\n${MARCA_DO_PLANO}\n1. Buscar estudos\n2. Responder em tabela`);
    const dois = pedidoComPlano(um, ["Só responder em tabela"]);
    expect(dois).toBe(`Compare café e chá.\n\n${MARCA_DO_PLANO}\n1. Só responder em tabela`); expect(semPlano(dois)).toBe("Compare café e chá.");
  });
  it("sem passos ou sem pedido, não inventa plano", () => {
    expect(pedidoComPlano("Compare café e chá.", [])).toBe("Compare café e chá."); expect(pedidoComPlano("Compare.", ["  ", ""])).toBe("Compare."); expect(pedidoComPlano("   ", ["um passo"])).toBe("");
  });
  it("sabe se a pessoa mudou o que foi proposto, sem se enganar com numeração ou espaço", () => {
    const proposto = ["Buscar estudos", "Responder em tabela"];
    expect(planoMudou(proposto, planoEmTexto(proposto))).toBe(false); expect(planoMudou(proposto, " - Buscar estudos\n\n- Responder  em tabela")).toBe(false);
    expect(planoMudou(proposto, "1. Responder em tabela\n2. Buscar estudos")).toBe(true); expect(planoMudou(proposto, "1. Buscar estudos")).toBe(true);
  });
});
