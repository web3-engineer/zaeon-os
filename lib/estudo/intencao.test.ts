import { describe, it, expect } from "vitest";
import { pedeCriarEstudo, pedeMoverPara } from "./intencao";

describe("pedeCriarEstudo", () => {
  it("devolve o tema", () => {
    expect(pedeCriarEstudo("cria um estudo de anatomia")).toBe("anatomia");
    expect(pedeCriarEstudo("Monta um estudo sobre redes neurais.")).toBe("redes neurais");
    expect(pedeCriarEstudo("faça um estudo da Revolução Francesa!")).toBe("Revolução Francesa");
    expect(pedeCriarEstudo("cria pra mim um estudo de cálculo?")).toBe("cálculo");
  });
  it("não casa o que não é pedido", () => {
    expect(pedeCriarEstudo("estuda comigo")).toBeNull();
    expect(pedeCriarEstudo("o que é um estudo de caso?")).toBeNull();
    expect(pedeCriarEstudo("estudar pra prova")).toBeNull();
    expect(pedeCriarEstudo("")).toBeNull();
    expect(pedeCriarEstudo("faz um estudo de caso da Apple")).toBeNull();
    expect(pedeCriarEstudo("faça um estudo de mercado sobre cafés")).toBeNull();
    expect(pedeCriarEstudo("abre um estudo de caso")).toBeNull();
    expect(pedeCriarEstudo("cria um estudo de viabilidade")).toBeNull();
    expect(pedeCriarEstudo("monta um estudo sobre impacto ambiental")).toBeNull();
  });
});

describe("pedeMoverPara", () => {
  it("devolve o título", () => {
    expect(pedeMoverPara("põe isso em Sistema Nervoso")).toBe("Sistema Nervoso");
    expect(pedeMoverPara("salva na lição Sistema Nervoso")).toBe("Sistema Nervoso");
    expect(pedeMoverPara("Guarde aqui para a lição Ossos.")).toBe("Ossos");
  });
  it("não casa", () => {
    expect(pedeMoverPara("põe açúcar")).toBeNull();
    expect(pedeMoverPara("explica o sistema nervoso")).toBeNull();
  });
});
