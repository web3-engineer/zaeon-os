// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import RigorDosResultados from "./RigorDosResultados";

afterEach(cleanup);
describe("rigor dos resultados, na tela", () => {
  it("começa fechada e vazia; mostra o desenho lido, os achados por tipo com o conselho e os avisos", () => {
    const { container } = render(<RigorDosResultados />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Resultados e discussão/), { target: { value: "Fizemos um levantamento com 300 pessoas. Tomar café causa insônia. O resultado sempre se repete. Em média, dormiram 6 horas." } });
    expect(screen.getByRole("status").textContent).toBe("4 frases lidas: 2 apontamentos e 2 avisos gerais."); expect(container.querySelector("[data-desenho]")!.textContent).toMatch(/^O texto descreve um estudo observacional/);
    expect(container.querySelector("[data-achado='causa']")!.textContent).toBe("Causa afirmada em estudo observacional (1)Troque por “está associado a” ou diga que desenho permitiria falar em causa.“Tomar café causa insônia.”");
    expect(container.querySelector("[data-achado='absoluto'] li")!.textContent).toBe("“O resultado sempre se repete.”"); expect(container.querySelector("[data-achado='quase']")).toBeNull();
    expect([...container.querySelectorAll("[data-avisos] li")].map((l) => l.textContent)).toEqual(["O texto não declara limitações nem ameaças à validade.", "Há média sem medida de variação (desvio padrão, erro padrão ou intervalo)."]);
    fireEvent.change(screen.getByLabelText(/^Resultados e discussão/), { target: { value: "A barra dilatou 2 mm com o calor." } });
    expect(screen.getByRole("status").textContent).toBe("1 frase lida: nenhum dos sinais apareceu."); expect(container.querySelector("[data-desenho]")!.textContent).toMatch(/não diz que tipo de estudo/);
  });
});
