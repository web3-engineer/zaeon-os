// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import DiarioGeral from "./DiarioGeral";
import { anotarNoDiario } from "@/lib/estudo/diario";

const d = (dia: number) => new Date(2026, 11, dia, 10);
beforeEach(() => { cleanup(); window.localStorage.clear(); });

describe("diário de todos os estudos", () => {
  it("sem diário nenhum não aparece", () => {
    const { container } = render(<DiarioGeral estudos={[{ id: "a", titulo: "Física 1" }]} agora={d(31)} />);
    expect(container.innerHTML).toBe("");
  });
  it("mostra os dias somados, a sequência e o estudo a retomar, que abre no clique", () => {
    anotarNoDiario(window.localStorage, "Física 1", { feitas: 1, respondidas: 2, seg: 300 }, d(24));
    anotarNoDiario(window.localStorage, "Química", { feitas: 1, respondidas: 0, seg: 120 }, d(30));
    anotarNoDiario(window.localStorage, "Química", { feitas: 2, respondidas: 3, seg: 400 }, d(31));
    const onAbrir = vi.fn();
    render(<DiarioGeral estudos={[{ id: "a", titulo: "Física 1" }, { id: "b", titulo: "Química" }]} onAbrir={onAbrir} agora={d(31)} />);
    expect(screen.getByText("Seu diário (3 dias de estudo, 2 seguidos)")).toBeTruthy();
    expect(screen.getByText("Física 1").parentElement?.textContent).toContain("está parado há 7 dias.");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Retomar este estudo" })); expect(onAbrir).toHaveBeenCalledWith("a");
  });
});
