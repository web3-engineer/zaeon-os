import { describe, expect, it } from "vitest";
import { analisarResultados, fraseDoPar, graficoDosGrupos, pEmTexto, relatorioEmMarkdown } from "./analiseDeResultados";

const ok = (t: string) => { const a = analisarResultados(t); if ("erro" in a) throw new Error(a.erro); return a; };
const COLUNAS = "controle;tratamento\n10;14\n11;15\n9;13\n10;16\n12;15\n10;14";
describe("análise de resultados", () => {
  it("cada coluna de números é um grupo: descrição certa e comparação de Welch", () => {
    const a = ok(COLUNAS);
    expect(a.formato).toBe("colunas"); expect(a.grupos.map((g) => [g.nome, g.d.n])).toEqual([["controle", 6], ["tratamento", 6]]);
    expect(a.grupos[0].d.media).toBeCloseTo(62 / 6, 9); expect(a.grupos[1].d.media).toBeCloseTo(14.5, 9);
    expect(a.pares.length).toBe(1); const p = a.pares[0]; expect(p.c.diferenca).toBeCloseTo(62 / 6 - 14.5, 9); expect(p.pAjustado).toBe(p.c.p); expect(p.passa).toBe(true); expect(p.c.p).toBeLessThan(0.001);
    const ic = /intervalo de 95% da diferença: ([\d,]+) a ([\d,]+)\)/.exec(fraseDoPar(p))!; expect(Number(ic[1].replace(",", "."))).toBeGreaterThan(2); expect(Number(ic[2].replace(",", "."))).toBeLessThan(6); expect(Number(ic[1].replace(",", "."))).toBeLessThan(4.167);
    expect(fraseDoPar(p)).toMatch(/^tratamento ficou 4,167 acima de controle .*p ajustado menor que 0,001; efeito grande .*passa no teste a 5%\.$/);
  });
  it("uma coluna de rótulo e uma de medida dá a mesma análise", () => {
    const linhas = ["grupo,valor", ...[10, 11, 9, 10, 12, 10].map((v) => `controle,${v}`), ...[14, 15, 13, 16, 15, 14].map((v) => `tratamento,${v}`)].join("\n");
    const a = ok(linhas), b = ok(COLUNAS);
    expect(a.formato).toBe("rotulos"); expect(a.grupos.map((g) => g.nome)).toEqual(["controle", "tratamento"]); expect(a.pares[0].c.p).toBeCloseTo(b.pares[0].c.p, 12);
  });
  it("várias comparações: o p é ajustado por Holm, nunca diminui e nunca passa de 1", () => {
    const a = ok("a\tb\tc\n10\t10,4\t14\n11\t11,2\t15\n9\t9,5\t13\n10\t10,1\t16\n12\t11,8\t15");
    expect(a.pares.length).toBe(3); const porP = [...a.pares].sort((x, y) => x.c.p - y.c.p);
    expect(porP[0].pAjustado).toBeCloseTo(Math.min(1, porP[0].c.p * 3), 12); expect(porP[1].pAjustado).toBeGreaterThanOrEqual(porP[0].pAjustado); expect(porP[2].pAjustado).toBeLessThanOrEqual(1);
    const ab = a.pares.find((p) => p.a === "a" && p.b === "b")!; expect(ab.passa).toBe(false); expect(fraseDoPar(ab)).toMatch(/não dá para afirmar que os grupos diferem/);
    expect(a.avisos.some((v) => /3 comparações.*Holm/.test(v))).toBe(true);
  });
  it("amostra pequena, célula que não é número e grupo de uma medida viram aviso; sem número vira erro em palavras", () => {
    const a = ok("x;y\n1;5\n2;n/d\n3;7\n4;8\n5;9\n6;6");
    expect(a.formato).toBe("colunas"); expect(a.avisos.some((v) => /1 célula não é número/.test(v))).toBe(true); expect(a.grupos[1].d.n).toBe(5);
    expect(ok("p;q\n1;2\n2;3\n3;5").avisos.some((v) => /"q" tem só 3 medidas/.test(v))).toBe(true);
    expect(ok("g;v\na;1\nb;2\nb;3").avisos.some((v) => /"a" tem uma medida só/.test(v))).toBe(true);
    expect(analisarResultados("")).toMatchObject({ erro: expect.stringMatching(/Cole a tabela/) }); expect(analisarResultados("nome;cor\nana;azul")).toMatchObject({ erro: expect.stringMatching(/coluna de números/) });
    expect(analisarResultados("só o cabeçalho")).toMatchObject({ erro: expect.any(String) });
    expect(ok(COLUNAS).avisos.at(-1)).toMatch(/antes e depois/);
  });
  it("o gráfico é um SVG sem texto perigoso e o relatório traz tabela, frases e avisos", () => {
    const a = ok('"<script>x</script>";b\n1;4\n2;5\n3;6\n2;5');
    const svg = graficoDosGrupos(a.grupos); expect(svg.startsWith("<svg")).toBe(true); expect(svg).not.toContain("<script>"); expect(svg).toContain("&lt;script&gt;"); expect(svg).toContain("n = 4");
    const r = relatorioEmMarkdown(ok(COLUNAS), { agora: new Date("2026-12-31T12:00:00Z") });
    expect(r).toContain("Feita em 2026-12-31"); expect(r).toContain("| controle | 6 | 10,33 |"); expect(r).toContain("## Comparações"); expect(r).toContain("## O que ter em conta");
    expect(relatorioEmMarkdown(a)).toContain("\\<script\\>"); expect(pEmTexto(0.0421)).toBe("0,042"); expect(pEmTexto(0.00001)).toBe("menor que 0,001");
  });
});
