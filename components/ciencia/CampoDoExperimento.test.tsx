// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import CampoDoExperimento from "./CampoDoExperimento";

afterEach(cleanup);
const poe = (v: string) => fireEvent.change(screen.getByLabelText("Descrição do experimento"), { target: { value: v } });
describe("campo do experimento, na tela", () => {
  it("começa fechado e vazio; mostra a área com as palavras e a lista; duas áreas e incerto têm sua frase", () => {
    const { container } = render(<CampoDoExperimento />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    poe("Titulação de uma solução para achar a concentração.");
    expect(screen.getByRole("status").textContent).toBe("Área: Química."); expect(container.querySelector("[data-area=quimica] p")!.textContent).toBe("Química, pelas palavras: solucao, titulacao, concentracao."); expect(container.querySelectorAll("[data-area=quimica] li")).toHaveLength(4);
    poe("Treinar um modelo num dataset e comparar com regressão; testar a hipótese com ANOVA."); expect(screen.getByRole("status").textContent).toMatch(/^O experimento fica entre /); expect(container.querySelectorAll("[data-area]")).toHaveLength(2);
    poe("Quero testar uma ideia."); expect(screen.getByRole("status").textContent).toMatch(/^Não deu para dizer a área/); expect(container.querySelector("[data-area]")).toBeNull();
  });
});
