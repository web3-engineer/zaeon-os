import { describe, expect, it } from "vitest";
import { anotarNoDiario, chaveDoDiario, diasDoDiario, lerRetratos, sequencia } from "./diario";

const guarda = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };
const d = (dia: number, h = 10) => new Date(2026, 11, dia, h);
const r = (feitas: number, respondidas: number, seg: number) => ({ feitas, respondidas, seg });

describe("diário do estudo", () => {
  it("um retrato por dia; o dia é a diferença para o anterior", () => {
    const g = guarda();
    expect(anotarNoDiario(g, "Física 1", r(0, 0, 0), d(27))).toEqual([]);
    anotarNoDiario(g, "Física 1", r(1, 4, 900), d(28));
    anotarNoDiario(g, "Física 1", r(2, 6, 1500), d(28, 22));
    anotarNoDiario(g, "Física 1", r(2, 6, 1500), d(29));
    anotarNoDiario(g, "Física 1", r(3, 9, 2400), d(30));
    expect(lerRetratos(g, "Física 1").map((x) => x.dia)).toEqual(["2026-12-28", "2026-12-30"]);
    expect(diasDoDiario(lerRetratos(g, "Física 1"))).toEqual([{ dia: "2026-12-30", licoes: 1, perguntas: 3, seg: 900 }, { dia: "2026-12-28", licoes: 2, perguntas: 6, seg: 1500 }]);
    expect(chaveDoDiario("Física 1")).toBe("zaeon.estudo.diario.v1:fisica-1");
  });
  it("sequência conta dias seguidos até hoje ou ontem", () => {
    const dias = ["2026-12-31", "2026-12-30", "2026-12-29", "2026-12-27"].map((dia) => ({ dia, licoes: 1, perguntas: 0, seg: 0 }));
    expect(sequencia(dias, d(31))).toBe(3); expect(sequencia(dias.slice(1), d(31))).toBe(2); expect(sequencia(dias.slice(3), d(31))).toBe(0); expect(sequencia([], d(31))).toBe(0);
  });
  it("guardado estragado, relógio que voltou e progresso apagado não quebram nem inventam", () => {
    const g = guarda();
    g.setItem(chaveDoDiario("X"), "{nao é json"); expect(lerRetratos(g, "X")).toEqual([]);
    g.setItem(chaveDoDiario("X"), JSON.stringify([{ dia: "ontem", feitas: 1 }, { dia: "2026-12-30", feitas: -3, respondidas: "9", seg: 70.9 }, null]));
    expect(lerRetratos(g, "X")).toEqual([{ dia: "2026-12-30", feitas: 0, respondidas: 0, seg: 70 }]);
    anotarNoDiario(g, "X", r(5, 5, 500), d(29)); expect(lerRetratos(g, "X")).toHaveLength(1);
    expect(diasDoDiario([{ dia: "2026-12-29", feitas: 4, respondidas: 8, seg: 600 }, { dia: "2026-12-30", feitas: 1, respondidas: 2, seg: 620 }])).toEqual([{ dia: "2026-12-29", licoes: 4, perguntas: 8, seg: 600 }]);
  });
});
