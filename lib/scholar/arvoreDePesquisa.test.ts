import { describe, expect, it } from "vitest";
import { lerArvore, planoDaArvore, planoEmTexto } from "./arvoreDePesquisa";

const ARV = ["Por que o modelo erra em datas?", "  - Os dados de treino têm datas?", "      * Quantas por idioma?", "      * Em que formatos?", "  - A tokenização quebra números?", "  - O teste mede isso direito?", "\t- Há vazamento no teste?", "  - Outros modelos erram igual?"].join("\n");
describe("árvore de pesquisa", () => {
  it("lê o recuo (espaços, tabulação, marcadores) e numera 1, 1.1, 1.1.1", () => {
    const { nos, avisos } = lerArvore(ARV + "\n\n# nota\n1. Segunda pesquisa\n   a) detalhe");
    expect(nos.map((n) => [n.id, n.nivel, n.pai])).toEqual([["1", 0, null], ["1.1", 1, "1"], ["1.1.1", 2, "1.1"], ["1.1.2", 2, "1.1"], ["1.2", 1, "1"], ["1.3", 1, "1"], ["1.3.1", 2, "1.3"], ["1.4", 1, "1"], ["2", 0, null], ["2.1", 1, "2"]]);
    expect(nos[2].texto).toBe("Quantas por idioma?"); expect(nos[8].texto).toBe("Segunda pesquisa"); expect(avisos).toEqual(["Há 2 perguntas sem recuo; tratei cada uma como uma pesquisa separada."]); expect(planoDaArvore("  \n")).toBeNull();
  });
  it("poda pela profundidade e pela largura, e o que está embaixo de um corte cai junto", () => {
    const p = planoDaArvore(ARV, { profundidade: 1, largura: 3, paralelo: 2 })!;
    expect(p.mantidos.map((n) => n.id)).toEqual(["1", "1.1", "1.2", "1.3"]); expect(p.cortados.map((c) => [c.no.id, c.motivo])).toEqual([["1.1.1", "profundidade"], ["1.1.2", "profundidade"], ["1.3.1", "profundidade"], ["1.4", "largura"]]);
    const q = planoDaArvore(ARV, { profundidade: 2, largura: 2 })!; expect(q.cortados.map((c) => [c.no.id, c.motivo])).toEqual([["1.3", "largura"], ["1.3.1", "ramo"], ["1.4", "largura"]]); expect(q.mantidos).toHaveLength(5);
  });
  it("trabalha um nível por vez, em lotes do tamanho pedido, e escreve o plano", () => {
    const p = planoDaArvore(ARV, { profundidade: 2, largura: 4, paralelo: 3 })!; expect(p.cortados).toEqual([]);
    expect(p.lotes.map((l) => l.map((n) => n.id))).toEqual([["1"], ["1.1", "1.2", "1.3"], ["1.4"], ["1.1.1", "1.1.2", "1.3.1"]]);
    const t = planoEmTexto(planoDaArvore(ARV, { profundidade: 1, largura: 2, paralelo: 5 })!);
    expect(t).toBe("Árvore de pesquisa: 3 de 8 perguntas, profundidade 1, largura 2, 5 por vez.\n\nRodada 1 (nível 0):\n  1 Por que o modelo erra em datas?\nRodada 2 (nível 1):\n  1.1 Os dados de treino têm datas?\n  1.2 A tokenização quebra números?\n\nFicaram de fora:\n  1.1.1 Quantas por idioma? (passa da profundidade)\n  1.1.2 Em que formatos? (passa da profundidade)\n  1.3 O teste mede isso direito? (passa da largura)\n  1.3.1 Há vazamento no teste? (o ramo acima foi cortado)\n  1.4 Outros modelos erram igual? (passa da largura)\n");
  });
  it("limites fora da faixa são ajustados e a pergunta sozinha recebe a dica", () => {
    const p = planoDaArvore("só a pergunta", { profundidade: 0, largura: 999, paralelo: Number.NaN })!; expect(p).toMatchObject({ profundidade: 1, largura: 20, paralelo: 3 }); expect(p.avisos).toEqual(["Só há a pergunta principal. Recue as subperguntas embaixo dela para formar a árvore."]);
  });
});
