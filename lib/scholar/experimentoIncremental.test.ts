import { describe, expect, it } from "vitest";
import { corridaEmTexto, lerFatores, planoEmTexto, planoIncremental } from "./experimentoIncremental";

describe("experimento incremental", () => {
  it("lê a grade: nomes sem diferença de maiúscula, números com vírgula ou ponto, repetidos e linhas ruins avisados", () => {
    const { fatores, avisos } = lerFatores("LR: 0,1; 0.01; 0.010\nlote = 32, 64\n# nota\notimizador: Adam, SGD, adam\nlinha solta\nlr: 9");
    expect(fatores).toEqual([{ nome: "lr", niveis: ["0.1", "0.01"] }, { nome: "lote", niveis: ["32", "64"] }, { nome: "otimizador", niveis: ["adam", "sgd"] }]);
    expect(avisos).toEqual(["Linha 5 da grade: não entendi. Escreva o fator, dois-pontos e os níveis separados por ponto e vírgula ou vírgula.", "O fator lr aparece duas vezes; fiquei com a primeira."]); expect(planoIncremental("", "x=1")).toBeNull();
  });
  it("lista só o que falta; repetida conta uma vez; fora da grade fica à parte com o motivo", () => {
    const p = planoIncremental("lr: 0.1, 0.01\nlote: 32, 64", "lr=0.1, lote=32\nLote=64; lr=0,1\nlr=0.1, lote=32\nlr=0.5, lote=32\nlr=0.1, seed=3\nqualquer coisa")!;
    expect(p.total).toBe(4); expect(p.feitas).toHaveLength(2); expect(p.repetidas).toBe(1); expect(p.faltam.map((c) => corridaEmTexto(c, p.fatores))).toEqual(["lr=0.01, lote=32", "lr=0.01, lote=64"]);
    expect(p.fora).toEqual([{ linha: 4, texto: "lr=0.5, lote=32", motivo: "lr=0.5 não é um nível da grade" }, { linha: 5, texto: "lr=0.1, seed=3", motivo: "o fator seed não está na grade" }, { linha: 6, texto: "qualquer coisa", motivo: 'não entendi "qualquer coisa"' }]); expect(p.assumidos).toEqual([]);
  });
  it("fator novo: as corridas antigas contam no primeiro nível dele, e isso é dito", () => {
    const p = planoIncremental("lr: 0.1, 0.01\ndropout: 0, 0.3", "lr=0.1\nlr=0.01")!;
    expect(p.assumidos).toEqual([{ fator: "dropout", nivel: "0", corridas: 2 }]); expect(p.faltam.map((c) => corridaEmTexto(c, p.fatores))).toEqual(["lr=0.1, dropout=0.3", "lr=0.01, dropout=0.3"]);
    expect(planoEmTexto(p)).toBe("Grade de 4 combinações (lr: 2, dropout: 2). 2 prontas, 2 faltam.\n2 corridas antigas não dizem o valor de dropout; contei como dropout=0.\n\nFalta rodar:\nlr=0.1, dropout=0.3\nlr=0.01, dropout=0.3");
  });
  it("nada feito lista a grade toda na ordem; tudo feito não lista nada; grade enorme não é listada", () => {
    expect(planoIncremental("a: 1, 2\nb: x, y", "")!.faltam.map((c) => `${c.a}${c.b}`)).toEqual(["1x", "1y", "2x", "2y"]);
    const t = planoIncremental("a: 1", "a=1")!; expect(t.faltam).toEqual([]); expect(planoEmTexto(t)).toBe("Grade de 1 combinação (a: 1). 1 pronta, 0 faltam.");
    const g = planoIncremental(Array.from({ length: 5 }, (_, i) => `f${i}: ${Array.from({ length: 8 }, (_, j) => j).join("; ")}`).join("\n"), "")!; expect(g).toMatchObject({ total: 32768, grande: true, faltam: [] }); expect(g.avisos[0]).toMatch(/^A grade inteira tem 32768 combinações/); expect(planoEmTexto(g)).toContain("0 prontas, o resto não foi listado.");
  });
});
