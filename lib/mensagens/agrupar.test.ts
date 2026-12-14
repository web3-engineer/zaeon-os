import { describe, it, expect } from "vitest";
import { agruparPorDia } from "./agrupar";

const m = (id: string, createdAt: string) => ({ id, createdAt });

describe("agruparPorDia", () => {
  const hoje = new Date(2026, 10, 28, 15, 0, 0);   // 28/11/2026, hora local
  it("Hoje / Ontem / data, mantendo a ordem", () => {
    const msgs = [
      m("1", new Date(2026, 10, 20, 9, 0).toISOString()),
      m("2", new Date(2026, 10, 27, 23, 59).toISOString()),
      m("3", new Date(2026, 10, 28, 0, 1).toISOString()),
      m("4", new Date(2026, 10, 28, 14, 0).toISOString()),
    ];
    const g = agruparPorDia(msgs, hoje);
    expect(g.map((x) => x.dia)).toEqual(["20 de novembro", "Ontem", "Hoje"]);
    expect(g.map((x) => x.msgs.map((y) => y.id))).toEqual([["1"], ["2"], ["3", "4"]]);
  });
  it("#968 PR 2: o dia por extenso; o ano só quando não é o deste ano", () => {
    const g = agruparPorDia([m("1", new Date(2026, 2, 3, 9, 0).toISOString()), m("2", new Date(2025, 11, 31, 9, 0).toISOString())], hoje);
    expect(g.map((x) => x.dia)).toEqual(["3 de março", "31 de dezembro de 2025"]);
  });
  it("lista vazia → nenhum grupo", () => {
    expect(agruparPorDia([], hoje)).toEqual([]);
  });
});
