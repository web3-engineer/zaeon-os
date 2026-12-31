import { describe, expect, it } from "vitest";
import { naturezaDoNumero, painelDaTabela } from "./painel";
import type { Tabela } from "./tabela";

const t = (colunas: string[], linhas: string[][]): Tabela => ({ colunas, linhas, separador: "," });

describe("painel de dados: o que um número é", () => {
  it("separa medida, taxa, ano e código pelo nome e pelos valores", () => {
    expect(naturezaDoNumero("Vendas", [10, 25, 31])).toBe("medida");
    expect(naturezaDoNumero("ID", [7, 3, 9])).toBe("codigo"); expect(naturezaDoNumero("Nº do pedido", [40, 10, 77])).toBe("codigo"); expect(naturezaDoNumero("CEP", [60000000, 60100100])).toBe("codigo");
    expect(naturezaDoNumero("seq", [1001, 1002, 1003, 1004])).toBe("codigo"); expect(naturezaDoNumero("qtd", [1, 2, 2, 4])).toBe("medida");
    expect(naturezaDoNumero("Ano", [2024, 2025])).toBe("ano"); expect(naturezaDoNumero("periodo", [2019, 2020, 2021])).toBe("ano");
    expect(naturezaDoNumero("Taxa de evasão (%)", [3.5, 4.1])).toBe("taxa"); expect(naturezaDoNumero("Preço unitário", [9.9, 12])).toBe("taxa"); expect(naturezaDoNumero("Média", [7, 8])).toBe("taxa");
    expect(naturezaDoNumero("Notas fiscais emitidas", [])).toBe("medida");
    expect(naturezaDoNumero("n", [12, 30, 30])).toBe("medida"); expect(naturezaDoNumero("N. do processo", [12, 30, 31])).toBe("codigo");
  });
  it("não soma código nem ano; taxa só tem média; o gráfico de soma usa a primeira medida de verdade", () => {
    const p = painelDaTabela(t(["id", "ano", "regiao", "preco", "vendas"], [["1", "2024", "Norte", "10", "100"], ["2", "2024", "Sul", "20", "50"], ["3", "2025", "Norte", "30", "25"], ["4", "2025", "Sul", "40", "5"]]));
    expect(p.cartoes).toEqual([{ nome: "linhas", valor: "4" }, { nome: "colunas", valor: "5" }, { nome: "ano", valor: "2024 a 2025" }, { nome: "preco (média)", valor: "25" }, { nome: "vendas (soma)", valor: "180" }, { nome: "vendas (média)", valor: "45" }]);
    expect(p.graficos.map((g) => g.titulo)).toEqual(["Linhas por regiao", "vendas por regiao (soma)"]);
    expect(p.graficos[1].barras).toEqual([{ rotulo: "Norte", valor: 125 }, { rotulo: "Sul", valor: 55 }]);
  });
  it("sem nenhuma medida não inventa gráfico de soma", () => {
    const p = painelDaTabela(t(["codigo", "tipo"], [["10", "a"], ["22", "b"], ["35", "a"]]));
    expect(p.cartoes).toHaveLength(2); expect(p.graficos.map((g) => g.titulo)).toEqual(["Linhas por tipo"]);
  });
});
