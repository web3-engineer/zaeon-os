import { describe, expect, it } from "vitest";
import { MAX_JANELAS, abrirJanela, alternarJanela, avisarJanela, fecharJanela, lerJanelas, minimizarJanela } from "./janelas";

const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24), D = "d".repeat(24);

describe("janelas de chat", () => {
  it("abrir: entra aberta no fim; abrir de novo traz pra frente e abre", () => {
    let js = abrirJanela([], A);
    js = abrirJanela(js, B);
    js = minimizarJanela(js, A);
    expect(abrirJanela(js, A)).toEqual([{ userId: B, aberta: true }, { userId: A, aberta: true }]);
  });
  it(`no máximo ${MAX_JANELAS}: a mais antiga sai`, () => {
    const js = [A, B, C, D].reduce(abrirJanela, [] as ReturnType<typeof abrirJanela>);
    expect(js.map((j) => j.userId)).toEqual([B, C, D]);
  });
  it("mensagem de quem não tem janela: aparece minimizada; quem já tem fica igual", () => {
    expect(avisarJanela([], A)).toEqual([{ userId: A, aberta: false }]);
    const aberta = [{ userId: A, aberta: true }];
    expect(avisarJanela(aberta, A)).toEqual(aberta);
  });
  it("alternar, minimizar e fechar", () => {
    const js = abrirJanela(abrirJanela([], A), B);
    expect(alternarJanela(js, A)).toEqual([{ userId: A, aberta: false }, { userId: B, aberta: true }]);
    expect(minimizarJanela(js, B)[1]).toEqual({ userId: B, aberta: false });
    expect(fecharJanela(js, A)).toEqual([{ userId: B, aberta: true }]);
  });
  it("lerJanelas: lixo vira vazio; tira repetidas e ids estranhos", () => {
    expect(lerJanelas(null)).toEqual([]);
    expect(lerJanelas("{")).toEqual([]);
    expect(lerJanelas(JSON.stringify({ a: 1 }))).toEqual([]);
    expect(lerJanelas(JSON.stringify([{ userId: A, aberta: true }, { userId: A, aberta: false }, { userId: "x", aberta: true }, { userId: B, aberta: "sim" }])))
      .toEqual([{ userId: A, aberta: true }]);
  });
});
