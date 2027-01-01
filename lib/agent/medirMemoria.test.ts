import { describe, expect, it } from "vitest";
import { medicaoEmMarkdown, medirMemoria, pct, piores } from "./medirMemoria";

describe("medição da busca na memória", () => {
  it("um caso perfeito e um que falha: medidas conferidas à mão", () => {
    const m = medirMemoria("quem é o orientador?; m1, m2; M1 m2 m9\nqual o prazo?; m3; m7, m8", 3);
    expect(m.casos).toHaveLength(2); expect(m.casos[0]).toMatchObject({ achados: ["m1", "m2"], faltaram: [], posicao: 1, cobertura: 1, ndcg: 1 }); expect(m.casos[0].precisao).toBeCloseTo(2 / 3);
    expect(m.casos[1]).toMatchObject({ achados: [], faltaram: ["m3"], posicao: null, cobertura: 0, precisao: 0, ndcg: 0 });
    expect(m).toMatchObject({ k: 3, acerto: 0.5, cobertura: 0.5, mrr: 0.5, ndcg: 0.5 }); expect(m.precisao).toBeCloseTo(1 / 3);
  });
  it("K corta a lista para acerto e cobertura, mas a posição olha a lista inteira; a ordem pesa no nDCG", () => {
    const m = medirMemoria("p; a; x y a", 2); expect(m.casos[0]).toMatchObject({ achados: [], faltaram: ["a"], posicao: 3, cobertura: 0 }); expect(m.mrr).toBeCloseTo(1 / 3);
    const topo = medirMemoria("p; a; a x", 2).ndcg, fundo = medirMemoria("p; a; x a", 2).ndcg; expect(topo).toBe(1); expect(fundo).toBeCloseTo(1 / Math.log2(3)); 
    expect(medirMemoria("p; a b; a a b", 2).casos[0].devolvidos).toEqual(["a", "b"]);
  });
  it("linhas sem campos ou sem esperado ficam de fora com o motivo; caso sem resposta é contado; K fora da faixa é ajustado", () => {
    const m = medirMemoria("# nota\nsó a pergunta\np1; ; m1\np2; m1;\n; m4; m4", 0);
    expect(m.ignoradas).toEqual([{ linha: 2, motivo: "faltam os campos; use pergunta; esperado; devolvido" }, { linha: 3, motivo: "não diz o que devia voltar" }]); expect(m.casos.map((c) => c.pergunta)).toEqual(["p2", "caso da linha 5"]); expect(m.semNada).toBe(1); expect(m.k).toBe(1);
    expect(medirMemoria("", 999)).toMatchObject({ k: 50, casos: [], acerto: 0, mrr: 0 }); expect(medirMemoria("p; a; a", Number.NaN).k).toBe(5);
  });
  it("os piores vêm primeiro e o relatório sai em Markdown", () => {
    const m = medirMemoria("boa; a; a\nmeia; a b; a x\nruim; c; x y", 2);
    expect(piores(m).map((c) => c.pergunta)).toEqual(["ruim", "meia"]); expect(pct(0.5)).toBe("50%"); expect(pct(1 / 3)).toBe("33,3%");
    const md = medicaoEmMarkdown(m); expect(md).toContain("3 casos, olhando os 2 primeiros resultados."); expect(md).toContain("| Acerto (ao menos um esperado) | 66,7% |"); expect(md).toContain("- ruim: faltou c; nenhum esperado voltou."); expect(md).toContain("- meia: faltou b; primeiro esperado na posição 1.");
    expect(medicaoEmMarkdown(medirMemoria("p; a; a"))).not.toContain("## Casos");
  });
});
