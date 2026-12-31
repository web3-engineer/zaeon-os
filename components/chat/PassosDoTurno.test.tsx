// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PassosDoTurno, UsoDaConversa } from "./PassosDoTurno";

describe("passos do turno e uso da conversa, na tela", () => {
  it("um passo só não mostra nada; dois ou mais mostram a conta e a lista", () => {
    const { container, rerender } = render(<PassosDoTurno passos={[{ rotulo: "Planejando", estado: "fazendo" }]} />);
    expect(container.innerHTML).toBe("");
    rerender(<PassosDoTurno passos={[{ rotulo: "Planejando", estado: "feito" }, { rotulo: "Buscando fontes", estado: "fazendo" }]} />);
    expect(screen.getByText("1 de 2 passos feitos")).toBeTruthy();
    expect(screen.getByText("Buscando fontes")).toBeTruthy();
    expect(screen.getByText("(em curso)")).toBeTruthy();
  });
  it("conversa curta não avisa; conversa cheia avisa", () => {
    const { container, rerender } = render(<UsoDaConversa textos={["oi", "olá"]} />);
    expect(container.innerHTML).toBe("");
    rerender(<UsoDaConversa textos={Array(10).fill("x".repeat(6000))} />);
    expect(screen.getByRole("status").textContent).toBe("Esta conversa já ocupa 63% do que a IA lê de uma vez.");
  });
});
