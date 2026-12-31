import { describe, expect, it } from "vitest";
import { A, L, MARGEM, caixaDaAnimacao, caminho, conferirJanela, eixos, mesmaForma, quadro, quadrosValidos, svgAnimado, tDoQuadro, todosOsQuadros } from "./animacao";
import { lerExpressao } from "./expressao";

const f = (t: string) => { const r = lerExpressao(t, ["x", "t"]); if (!r.ok) throw new Error(r.erro); return r.f; };
const J = { xMin: -5, xMax: 5, tMin: 0, tMax: 6 };
describe("animação matemática", () => {
  it("quadros, tempo de cada quadro e janela conferida", () => {
    const q = quadro(f("x + t"), J, 2, 11); expect(q).toEqual([-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7]);
    expect(tDoQuadro(J, 0, 4)).toBe(0); expect(tDoQuadro(J, 3, 4)).toBe(6); expect(tDoQuadro(J, 1, 4)).toBe(2); expect(tDoQuadro(J, 0, 1)).toBe(0);
    expect(quadrosValidos(1)).toBe(2); expect(quadrosValidos(9999)).toBe(120); expect(quadrosValidos(NaN)).toBe(48); expect(todosOsQuadros(f("x"), J, 3)).toHaveLength(3);
    expect(conferirJanela(J)).toEqual([]); expect(conferirJanela({ ...J, xMax: -5 })).toEqual(["o x final precisa ser maior que o x inicial"]); expect(conferirJanela({ ...J, tMax: -1 })).toEqual(["o t final não pode ser menor que o t inicial"]); expect(conferirJanela({ ...J, xMin: NaN })).toEqual(["os limites precisam ser números"]);
    expect(quadro(f("raiz(x)"), J, 0, 3).map((y) => Number.isNaN(y))).toEqual([true, false, false]); expect(Number.isNaN(quadro(f("1/x"), { ...J, xMin: 0, xMax: 1 }, 0, 2)[0])).toBe(true);
  });
  it("a caixa vale para a animação toda, aguenta função constante e assíntota", () => {
    const c = caixaDaAnimacao(todosOsQuadros(f("sen(x + t)"), J, 24), J)!; expect(c.yMin).toBeLessThan(-1); expect(c.yMin).toBeGreaterThan(-1.3); expect(c.yMax).toBeGreaterThan(1); expect(c.yMax).toBeLessThan(1.3);
    const k = caixaDaAnimacao(todosOsQuadros(f("3"), J, 2), J)!; expect(k.yMin).toBeLessThan(3); expect(k.yMax).toBeGreaterThan(3);
    const t = caixaDaAnimacao(todosOsQuadros(f("tg(x)"), J, 2), J)!; expect(t.yMax).toBeLessThan(60); expect(caixaDaAnimacao(todosOsQuadros(f("raiz(-1 - x^2)"), J, 2), J)).toBeNull();
    expect(eixos({ xMin: -1, xMax: 1, yMin: -1, yMax: 1 })).toEqual({ x0: L / 2, y0: A / 2 }); expect(eixos({ xMin: 1, xMax: 2, yMin: 1, yMax: 2 })).toEqual({ x0: null, y0: null });
  });
  it("o caminho fica dentro do desenho, levanta a caneta onde a função não existe e não liga os dois lados de uma assíntota", () => {
    const c = { xMin: 0, xMax: 2, yMin: 0, yMax: 2 };
    expect(caminho([0, 1, 2], c)).toBe(`M${MARGEM} ${A - MARGEM}L${L / 2} ${A / 2}L${L - MARGEM} ${MARGEM}`);
    expect(caminho([0, NaN, 2], c).match(/M/g)).toHaveLength(2); expect(caminho([NaN, NaN], c)).toBe("");
    const tg = todosOsQuadros(f("tg(x)"), J, 2), ct = caixaDaAnimacao(tg, J)!; expect(caminho(tg[0], ct).match(/M/g)!.length).toBeGreaterThanOrEqual(3);
    const zz = todosOsQuadros(f("sen(8x)"), J, 2), cz = caixaDaAnimacao(zz, J)!; expect(caminho(zz[0], cz).match(/M/g)).toHaveLength(1); // oscilar não vira pedaços (acima de uns 15 ciclos por unidade a amostragem já não acompanha)
    expect(mesmaForma(["M1 2L3 4", "M5 6L7 8"])).toBe(true); expect(mesmaForma(["M1 2L3 4", "M5 6M7 8"])).toBe(false);
  });
  it("o SVG animado tem um quadro por valor, escapa a fórmula e não tem script", () => {
    const s = svgAnimado({ formula: "sen(x + t) <b>", f: f("sen(x + t)"), janela: J, quadros: 12, segundos: 4 })!;
    expect(s.startsWith("<svg xmlns=")).toBe(true); expect(s).toContain('dur="4s"'); expect(s).toContain('calcMode="linear"'); expect(s.match(/values="([^"]+)"/)![1].split(";")).toHaveLength(12);
    expect(s).toContain("sen(x + t) &lt;b&gt;"); expect(s).not.toContain("<script"); expect(s).not.toContain("<b>");
    expect(svgAnimado({ formula: "x", f: f("x"), janela: { ...J, tMax: 0 }, quadros: 12, segundos: 4 })).not.toContain("<animate");
    expect(svgAnimado({ formula: "r", f: f("raiz(-1 - x^2)"), janela: J, quadros: 4, segundos: 4 })).toBeNull();
    expect(svgAnimado({ formula: "r", f: f("raiz(x - t)"), janela: J, quadros: 6, segundos: 999 })).toContain('calcMode="discrete"');
  });
});
