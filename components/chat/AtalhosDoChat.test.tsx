// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AtalhosDoChat } from "./AtalhosDoChat";

describe("atalhos do chat na tela", () => {
  it("lista só o que a sala atende e dispara as ações", () => {
    const focar = vi.fn(), nova = vi.fn();
    render(<details data-testid="pai"><summary>Ajustes</summary><AtalhosDoChat acoes={{ focar, nova }} /><textarea aria-label="campo" /></details>);
    expect(screen.getByText("Ir para o campo de mensagem")).toBeTruthy();
    expect(screen.queryByText("Parar a resposta em andamento")).toBeNull();
    fireEvent.keyDown(window, { key: "/" });
    expect(focar).toHaveBeenCalledTimes(1);
    screen.getByLabelText("campo").focus();
    fireEvent.keyDown(window, { key: "/" });
    expect(focar).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "o", ctrlKey: true, shiftKey: true });
    expect(nova).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "Escape" });
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(window, { key: "?" });
    expect((screen.getByTestId("pai") as HTMLDetailsElement).open).toBe(true);
    expect((screen.getByText("Atalhos do teclado").parentElement as HTMLDetailsElement).open).toBe(true);
  });
});
