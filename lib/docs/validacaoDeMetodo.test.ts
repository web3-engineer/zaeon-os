import { describe, expect, it } from "vitest";
import { lerCurva, lerRepeticoes, relatorioDaValidacao, validarMetodo } from "./validacaoDeMetodo";

const ok = (o: Parameters<typeof validarMetodo>[0]) => { const v = validarMetodo(o); if ("erro" in v) throw new Error(v.erro); return v; };
describe("validação de método analítico", () => {
  it("reta perfeita: inclinação, intercepto, r² = 1 e limites zero", () => {
    const l = ok({ curva: "conc;resp\n1;5\n2;7\n3;9\n4;11\n5;13" }).linearidade!;
    expect(l.inclinacao).toBeCloseTo(2, 10); expect(l.intercepto).toBeCloseTo(3, 10); expect(l.r2).toBeCloseTo(1, 10); expect(l.desvioDosResiduos).toBeCloseTo(0, 8); expect(l.ld).toBeCloseTo(0, 8); expect(l.faixa).toEqual([1, 5]); expect(l.n).toBe(5);
  });
  it("curva com ruído: confere com a conta feita à mão", () => {
    // x = 1..5, y = 2.1, 3.9, 6.2, 7.8, 10.1 → b = 1.99, a = 0.05, SQR = 0.107, s = sqrt(0.107/3)
    const v = ok({ curva: "1\t2,1\n2\t3,9\n3\t6,2\n4\t7,8\n5\t10,1" }), l = v.linearidade!, s = Math.sqrt(0.107 / 3);
    expect(l.inclinacao).toBeCloseTo(1.99, 10); expect(l.intercepto).toBeCloseTo(0.05, 10); expect(l.desvioDosResiduos).toBeCloseTo(s, 10); expect(l.r2).toBeCloseTo(1 - 0.107 / 39.708, 10);
    expect(l.ld).toBeCloseTo((3.3 * s) / 1.99, 10); expect(l.lq).toBeCloseTo((10 * s) / 1.99, 10);
    expect(v.achados[0]).toMatchObject({ ok: true }); expect(v.achados[0].texto).toMatch(/^Linearidade: r² = 0,99731 em 5 pontos, de 1 a 5 \(referência: pelo menos 0,99\)\.$/);
  });
  it("precisão e exatidão: desvio padrão relativo e recuperação, com veredito pelos valores de referência", () => {
    const v = ok({ repeticoes: "99,8 100,2 100,1 99,9 100,0 100,3", esperado: 100 });
    expect(v.precisao!.media).toBeCloseTo(100.05, 10); expect(v.precisao!.dpr).toBeCloseTo((Math.sqrt(0.175 / 5) / 100.05) * 100, 10); expect(v.exatidao!.recuperacao).toBeCloseTo(100.05, 10);
    expect(v.achados.map((a) => a.ok)).toEqual([true, true]); expect(v.achados[1].texto).toMatch(/recuperação média de 100,05% frente ao valor esperado de 100/);
    const ruim = ok({ repeticoes: "90; 100; 110; 95; 105; 100", esperado: 120 }); expect(ruim.achados.map((a) => a.ok)).toEqual([false, false]);
    expect(ok({ repeticoes: "1 2 3" }).exatidao).toBeUndefined();
  });
  it("avisos: poucos pontos, poucas repetições, limite acima do menor ponto, concentração repetida, linha ignorada e a nota sobre a norma", () => {
    const v = ok({ curva: "x,y\n1,2.0\n1,2.6\n5,9.0\n10,21.5\nabc,3", repeticoes: "5 5,1 4,9" });
    expect(v.avisos.some((a) => /1 linha da curva não tem dois números/.test(a))).toBe(true); expect(v.avisos.some((a) => /A curva tem 4 pontos/.test(a))).toBe(true);
    expect(v.avisos.some((a) => /limite de quantificação estimado .* fica acima do menor ponto/.test(a))).toBe(true); expect(v.avisos.some((a) => /concentrações repetidas/.test(a))).toBe(true);
    expect(v.avisos.some((a) => /São 3 repetições/.test(a))).toBe(true); expect(v.avisos.at(-1)).toMatch(/norma do seu ensaio/);
    expect(ok({ curva: "1;2\n2;4" }).avisos[0]).toMatch(/pelo menos 3 pontos/); expect(ok({ curva: "2;1\n2;2\n2;3" }).avisos[0]).toMatch(/mesma concentração/);
    expect(ok({ repeticoes: "7" }).avisos[0]).toMatch(/Uma repetição só/); expect(ok({ repeticoes: "-1 1" }).avisos[0]).toMatch(/média das repetições é zero/);
  });
  it("leitura tolerante e entradas vazias", () => {
    expect(lerCurva("conc resp\n1 2\n2 4,5").pontos).toEqual([[1, 2], [2, 4.5]]); expect(lerCurva("1;2\n3;4").pontos).toEqual([[1, 2], [3, 4]]); expect(lerCurva("").pontos).toEqual([]);
    expect(lerRepeticoes("1,5; 2,5\n3 x 4")).toEqual([1.5, 2.5, 3, 4]); expect(validarMetodo({})).toMatchObject({ erro: expect.stringMatching(/Cole a curva/) }); expect(validarMetodo({ curva: "só texto", repeticoes: "nada" })).toMatchObject({ erro: expect.any(String) });
  });
  it("o relatório traz as seções medidas, o veredito e o que ficou de fora", () => {
    const r = relatorioDaValidacao(ok({ curva: "1;2,1\n2;3,9\n3;6,2\n4;7,8\n5;10,1", repeticoes: "99,8 100,2 100,1 99,9 100,0 100,3", esperado: 100 }), { agora: new Date("2026-12-31T12:00:00Z"), metodo: "Cafeína por UV\n# falso" });
    expect(r.startsWith("# Validação de método analítico: Cafeína por UV \\# falso\n")).toBe(true); expect(r).toContain("Contas feitas em 2026-12-31");
    expect(r).toContain("- Reta: resposta = 1,99 × concentração + 0,05"); expect(r).toContain("## Precisão (repetibilidade)"); expect(r).toContain("## Exatidão"); expect(r.match(/^- Atende\. /gm)!.length).toBe(3);
    expect(r).toContain("Não foram avaliadas seletividade, robustez nem precisão intermediária."); expect(relatorioDaValidacao(ok({ repeticoes: "1 2" }))).not.toContain("## Linearidade");
  });
});
