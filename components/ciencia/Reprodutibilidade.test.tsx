// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Reprodutibilidade from "./Reprodutibilidade";

afterEach(cleanup);
describe("lista de reprodutibilidade, na tela", () => {
  it("começa fechada e vazia; mostra o que falta e, fechado, onde o texto fala de cada item", () => {
    const { container } = render(<Reprodutibilidade />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Plano ou seção/), { target: { value: "Usamos 480 participantes. Os grupos foram randomizados. O código não está disponível." } });
    expect(screen.getByRole("status").textContent).toBe("O texto fala de 2 dos 10 itens."); expect(container.querySelectorAll("[data-falta] li")).toHaveLength(8);
    expect(container.querySelector("[data-falta] li")!.textContent).toBe("Linha de base. Com o que o resultado é comparado: método anterior, grupo controle ou placebo.");
    const tem = container.querySelector("[data-tem]") as HTMLDetailsElement; expect(tem.open).toBe(false); expect([...tem.querySelectorAll("li")].map((x) => x.textContent)).toEqual(["Tamanho da amostra: “Usamos 480 participantes.”", "Separação entre ajuste e teste: “Os grupos foram randomizados.”"]);
  });
});
