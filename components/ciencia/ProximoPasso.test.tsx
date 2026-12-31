// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ProximoPasso from "./ProximoPasso";

afterEach(cleanup);
const T = /^Tentativas, uma por linha/;
describe("próximo passo do experimento, na tela", () => {
  it("começa fechado e vazio; as tentativas viram a decisão, e a meta e o sentido mudam a resposta", () => {
    const { container } = render(<ProximoPasso />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText(T), { target: { value: "base; 70; 0,5\nA; 73; 0,5\nB; 76; 0,5\nlinha ruim" } });
    expect(screen.getByRole("status").textContent).toBe("Refinar"); expect(container.querySelector("[data-decisao]")!.textContent).toContain("B ganha da base por 6, mais que o ruído de 0,5, e ainda há avanço recente.Continuar ajustando a partir de B."); expect(container.querySelector("[data-decisao]")!.textContent).toContain("Não entendi a linha 4; ficaram de fora.");
    fireEvent.change(screen.getByLabelText("Meta (opcional)"), { target: { value: "75" } }); expect(screen.getByRole("status").textContent).toBe("Seguir em frente"); expect(container.querySelector("[data-decisao]")!.getAttribute("data-decisao")).toBe("seguir");
    fireEvent.change(screen.getByLabelText("O que é melhor"), { target: { value: "menor" } }); expect(screen.getByRole("status").textContent).toBe("Refinar"); expect(container.querySelector("[data-decisao]")!.textContent).toContain("Continuar ajustando a partir de base.");
  });
  it("uma tentativa só, texto solto e meta que não é número avisam em palavras", () => {
    render(<ProximoPasso />);
    fireEvent.change(screen.getByLabelText(T), { target: { value: "base; 70" } }); expect(screen.getByRole("alert").textContent).toBe("Só reconheci uma tentativa. Preciso da base e de pelo menos mais uma.");
    fireEvent.change(screen.getByLabelText(T), { target: { value: "nada aqui" } }); expect(screen.getByRole("alert").textContent).toMatch(/^Não reconheci as tentativas/);
    fireEvent.change(screen.getByLabelText(T), { target: { value: "base; 70\nA; 71" } }); fireEvent.change(screen.getByLabelText("Meta (opcional)"), { target: { value: "alta" } }); expect(screen.getByRole("alert").textContent).toBe("A meta precisa ser um número."); expect(screen.getByRole("status").textContent).toBe("Refinar");
  });
});
