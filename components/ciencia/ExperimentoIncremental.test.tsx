// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ExperimentoIncremental from "./ExperimentoIncremental";

afterEach(cleanup);
const G = /^Grade:/, F = /^Corridas já feitas/;
describe("experimento incremental, na tela", () => {
  it("começa fechado e vazio; a grade e as corridas viram o que falta, com o que foi assumido e o que ficou de fora", () => {
    const { container } = render(<ExperimentoIncremental />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText(G), { target: { value: "lr: 0.1, 0.01\ndropout: 0, 0.3" } }); expect(screen.getByRole("status").textContent).toBe("Grade de 4 combinações: 0 prontas, 4 faltam.");
    fireEvent.change(screen.getByLabelText(F), { target: { value: "lr=0.1\nlr=0.1\nlr=0.9" } });
    expect(screen.getByRole("status").textContent).toBe("Grade de 4 combinações: 1 pronta, 3 faltam. 1 corrida repetida foi contada uma vez só.");
    expect(container.querySelector("[data-avisos]")!.textContent).toBe("2 corridas antigas não dizem o valor de dropout; contei como dropout=0. Se não era esse o valor, escreva-o nas corridas.");
    expect([...container.querySelectorAll("[data-faltam] li")].map((l) => l.textContent)).toEqual(["lr=0.1, dropout=0.3", "lr=0.01, dropout=0", "lr=0.01, dropout=0.3"]); expect(container.querySelector("[data-fora]")!.textContent).toContain("Linha 3: lr=0.9 (lr=0.9 não é um nível da grade).");
    fireEvent.change(screen.getByLabelText(G), { target: { value: "lr: 0.1" } }); fireEvent.change(screen.getByLabelText(F), { target: { value: "lr=0.1" } }); expect(container.textContent).toContain("Não falta nada: a grade inteira já foi rodada.");
  });
  it("grade que não dá para ler avisa em palavras", () => {
    render(<ExperimentoIncremental />); fireEvent.change(screen.getByLabelText(G), { target: { value: "sem dois pontos" } }); expect(screen.getByRole("alert").textContent).toMatch(/^Não reconheci a grade/);
  });
});
