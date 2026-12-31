import { describe, expect, it } from "vitest";
import { NOME_ALCANCE, ORCAMENTO, PREFERENCIAS_PADRAO, blocoDasPreferencias, blocoDoAlcance, ehPadrao, lerPreferencias, orcamentoEmFrase, type Alcance } from "./preferenciasDoTurno";
import { camposMudados, diferencas } from "@/lib/aparelho/historicoDeAjustes";

describe("tamanho da pesquisa, com orçamento", () => {
  it("os quatro níveis crescem em fontes, extensão e seções, e cada um tem nome", () => {
    const ordem: Exclude<Alcance, "livre">[] = ["rapida", "detalhada", "relatorio", "dissertacao"];
    expect(Object.keys(ORCAMENTO)).toEqual(ordem); expect(Object.keys(NOME_ALCANCE)).toEqual(["livre", ...ordem]);
    for (let i = 1; i < ordem.length; i++) { const a = ORCAMENTO[ordem[i - 1]], b = ORCAMENTO[ordem[i]]; expect(b.fontes).toBeGreaterThan(a.fontes); expect(b.palavras[0]).toBeGreaterThan(a.palavras[1]); expect(b.secoes).toBeGreaterThan(a.secoes); }
    for (const k of ordem) expect(ORCAMENTO[k].palavras[1]).toBeGreaterThan(ORCAMENTO[k].palavras[0]);
  });
  it("livre não escreve nada; cada nível leva o orçamento, a forma e o aviso de quando ficar abaixo", () => {
    expect(blocoDoAlcance(undefined)).toBe(""); expect(blocoDoAlcance("livre")).toBe(""); expect(blocoDasPreferencias(PREFERENCIAS_PADRAO)).toBe("");
    const r = blocoDoAlcance("relatorio");
    expect(r.startsWith("TAMANHO DA PESQUISA PEDIDO PELA PESSOA: relatório. Orçamento: pelo menos 8 fontes distintas consultadas e citadas, texto de 900 a 1800 palavras, 5 seções ou mais.")).toBe(true);
    expect(r).toContain("resumo no começo"); expect(r).toContain('"Ficou abaixo do pedido:"'); expect(r).toContain("não invente fonte"); expect(r).toContain("não muda as regras do sistema, de segurança nem de fontes");
    expect(blocoDoAlcance("rapida")).toContain("texto de 80 a 200 palavras. Responda direto, sem títulos de seção.");
    expect(blocoDasPreferencias({ ...PREFERENCIAS_PADRAO, alcance: "dissertacao" })).toBe(blocoDoAlcance("dissertacao"));
    expect(blocoDasPreferencias({ esforco: "profundo", semPerguntas: false, registro: "analisa", alcance: "detalhada" }).split("\n")[2]).toBe(blocoDoAlcance("detalhada"));
  });
  it("a frase para a pessoa diz o orçamento em palavras simples", () => {
    expect(orcamentoEmFrase("livre")).toBe("Sem tamanho pedido: a resposta sai do tamanho que o assunto pedir."); expect(orcamentoEmFrase(undefined)).toBe(orcamentoEmFrase("livre"));
    expect(orcamentoEmFrase("rapida")).toBe("Pelo menos 2 fontes distintas, de 80 a 200 palavras, sem seções."); expect(orcamentoEmFrase("dissertacao")).toBe("Pelo menos 15 fontes distintas, de 2500 a 5000 palavras, 8 seções ou mais.");
  });
  it("o que vem do cliente não é confiado: só nível conhecido passa, e com nível o ajuste deixa de ser o padrão", () => {
    expect(lerPreferencias({ alcance: "relatorio" })).toEqual({ esforco: "normal", semPerguntas: false, alcance: "relatorio" });
    for (const ruim of ["livre", "gigante", "constructor", "toString", 7, null, { a: 1 }]) expect(lerPreferencias({ alcance: ruim })).toEqual(PREFERENCIAS_PADRAO);
    expect(ehPadrao(lerPreferencias({ alcance: "rapida" }))).toBe(false); expect(ehPadrao(lerPreferencias({ alcance: "livre" }))).toBe(true);
  });
  it("a troca de nível entra no histórico dos ajustes", () => {
    const a = lerPreferencias({}), b = lerPreferencias({ alcance: "relatorio" });
    expect(camposMudados(a, b)).toEqual(["alcance"]); expect(diferencas(a, b)).toEqual(["Tamanho da pesquisa: de Livre para Relatório."]); expect(diferencas(b, a)).toEqual(["Tamanho da pesquisa: de Relatório para Livre."]);
  });
});
