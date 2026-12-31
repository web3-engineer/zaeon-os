import { describe, expect, it } from "vitest";
import { comMedias, errosDasBarras, figuraSvg, intervalo, passoDoEixo, pxDaFigura, t95 } from "./figura";
import { parseGraficoDados } from "./graficoDados";
import { painelDaTabela, blocoDoGrafico } from "@/lib/docs/painel";
import { lerCsv } from "@/lib/docs/tabela";

describe("figura de publicação", () => {
  it("intervalo de 95% com t de Student; com um valor só não há intervalo", () => {
    expect(intervalo([10, 12, 14])).toEqual({ n: 3, media: 12, desvio: 2, erroPadrao: 1.155, ic95: [7.031, 16.969], meiaLargura: 4.969 });
    expect(intervalo([5])).toBeNull();
    expect([t95(1), t95(29), t95(200)]).toEqual([12.706, 2.045, 1.96]);
  });
  it("o erro de cada barra: margem, limites ou amostra; barra inválida não desalinha", () => {
    const json = JSON.stringify({ titulo: "Sono", fonte: "Ensaio X", tipoErro: "desvio padrão", barras: [{ rotulo: "Controle", valor: 7, erro: 0.5 }, { rotulo: "", valor: 3, erro: 9 }, { rotulo: "Café", valor: 5.5, min: 5, max: 6.2 }, { rotulo: "Chá", valor: 6 }] });
    expect(errosDasBarras(json)).toEqual({ tipo: "desvio padrão", erros: [{ baixo: 6.5, alto: 7.5 }, { baixo: 5, alto: 6.2 }, null] });
    const amostra = JSON.stringify({ titulo: "t", fonte: "f", barras: [{ rotulo: "A", valores: [10, 12, 14] }, { rotulo: "B", valor: 4 }] });
    expect(errosDasBarras(amostra)).toEqual({ tipo: "intervalo de confiança de 95%", erros: [{ baixo: 7.031, alto: 16.969, n: 3 }, null] });
    const g = parseGraficoDados(comMedias(amostra));
    expect(g.ok && g.grafico.pontos[0]).toEqual({ label: "A", valor: 12 });
    expect(errosDasBarras(JSON.stringify({ barras: [{ rotulo: "A", valor: 1 }, { rotulo: "B", valor: 2 }] }))).toBeNull();
    expect(errosDasBarras("{quebrado")).toBeNull();
  });
  it("a figura é um SVG em milímetros com eixo redondo e hastes; 85 mm a 300 dpi dão 1004 px", () => {
    expect([passoDoEixo(7.5), passoDoEixo(84), passoDoEixo(0.9), passoDoEixo(0)]).toEqual([2, 20, 0.2, 1]);
    const json = JSON.stringify({ titulo: "Sono <h>", fonte: "Ensaio X", unidade: "h", barras: [{ rotulo: "Controle", valor: 7, erro: 0.5 }, { rotulo: "Café", valor: 5.5, erro: 0.4 }] });
    const g = parseGraficoDados(json);
    if (!g.ok) throw new Error("gráfico");
    const svg = figuraSvg(g.grafico, errosDasBarras(json));
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="85mm" height="60mm" viewBox="0 0 85 60"')).toBe(true);
    expect(svg).toContain("<title>Sono &lt;h&gt;</title>");
    expect((svg.match(/<rect /g) ?? []).length).toBe(3);
    expect((svg.match(/<g stroke="#000"/g) ?? []).length).toBe(2);
    expect(svg).toContain("Hastes: margem informada. Fonte: Ensaio X.");
    expect(svg).toContain(">8</text>");
    expect(pxDaFigura(85, 60)).toEqual({ largura: 1004, altura: 709 });
  });
});

describe("painel de dados", () => {
  it("cartões, gráficos por categoria e avisos, tudo contado pelo código", () => {
    const t = lerCsv("cidade,produto,valor,codigo\nFortaleza,A,10,x1\nFortaleza,B,20,x2\nRecife,A,5,x3\nRecife,A,,x4\n");
    const p = painelDaTabela(t);
    expect(p.cartoes.slice(0, 4)).toEqual([{ nome: "linhas", valor: "4" }, { nome: "colunas", valor: "4" }, { nome: "valor (soma)", valor: "35" }, { nome: "valor (média)", valor: "11,67" }]);
    expect(p.graficos.map((g) => g.titulo)).toEqual(["Linhas por cidade", "valor por cidade (soma)", "Linhas por produto", "valor por produto (soma)"]);
    expect(p.graficos[1].barras).toEqual([{ rotulo: "Fortaleza", valor: 30 }, { rotulo: "Recife", valor: 5 }]);
    expect(p.graficos[2].barras).toEqual([{ rotulo: "A", valor: 3 }, { rotulo: "B", valor: 1 }]);
    expect(p.avisos).toEqual(["Há células em branco em “valor” (1)."]);
    expect(parseGraficoDados(blocoDoGrafico(p.graficos[0], "vendas.csv")).ok).toBe(true);
  });
});
