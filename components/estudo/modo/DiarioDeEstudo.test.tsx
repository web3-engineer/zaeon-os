// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import DiarioDeEstudo, { fraseDoDia } from "./DiarioDeEstudo";
import { chaveDoDiario } from "@/lib/estudo/diario";
import type { ResumoDoEstudo } from "@/lib/estudo/resultado";

const resumo = (feitas: number, respondidas: number, seg: number): ResumoDoEstudo => ({ fases: [], licoes: 5, feitas, seg, respondidas, dePrimeira: 0 });
const agora = new Date(2026, 11, 31, 10);
beforeEach(() => { cleanup(); window.localStorage.clear(); });

describe("diário do estudo na tela", () => {
  it("estudo zerado não mostra diário", () => {
    const { container } = render(<DiarioDeEstudo titulo="Física 1" resumo={resumo(0, 0, 0)} agora={agora} />);
    expect(container.textContent).toBe("");
  });
  it("anota hoje, soma ao que já havia e mostra a sequência", () => {
    window.localStorage.setItem(chaveDoDiario("Física 1"), JSON.stringify([{ dia: "2026-12-29", feitas: 1, respondidas: 3, seg: 600 }, { dia: "2026-12-30", feitas: 2, respondidas: 5, seg: 1500 }]));
    render(<DiarioDeEstudo titulo="Física 1" resumo={resumo(3, 5, 1560)} agora={agora} />);
    expect(screen.getByText("Diário do estudo (3 dias, 3 seguidos)")).toBeTruthy();
    expect(screen.getByText(/quinta-feira, 31 de dezembro/)).toBeTruthy();
    expect(screen.getByText(": 1 lição feita, 1 min de estudo")).toBeTruthy();
    expect(screen.getByText(": 1 lição feita, 2 perguntas respondidas, 15 min de estudo")).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem(chaveDoDiario("Física 1"))!)).toHaveLength(3);
  });
  it("a frase do dia só fala do que houve", () => {
    expect(fraseDoDia({ dia: "2026-12-31", licoes: 0, perguntas: 1, seg: 20 })).toBe("1 pergunta respondida");
    expect(fraseDoDia({ dia: "2026-12-31", licoes: 2, perguntas: 0, seg: 3900 })).toBe("2 lições feitas, 1 h 05 de estudo");
  });
});
