// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ValidacaoDeMetodo from "./ValidacaoDeMetodo";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe("validação de método, na tela", () => {
  it("começa fechada e vazia; o exemplo mostra os números e os três vereditos; baixar entrega o relatório", () => {
    let blob: Blob | null = null; URL.createObjectURL = ((b: Blob) => { blob = b; return "blob:x"; }) as never; URL.revokeObjectURL = (() => {}) as never;
    let nome = ""; vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { nome = this.download; });
    const { container } = render(<ValidacaoDeMetodo />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(container.querySelector("dl")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Usar dados de exemplo" }));
    expect(container.querySelector("dl")!.textContent).toMatch(/Reta1,99 × c \+ 0,05r²0,99731/); expect(container.querySelector("dl")!.textContent).toMatch(/Recuperação100,05%/);
    expect([...container.querySelectorAll("[data-vereditos] li")].map((l) => l.textContent!.slice(0, 7))).toEqual(["Atende.", "Atende.", "Atende."]);
    fireEvent.click(screen.getByRole("button", { name: "Baixar o relatório" })); expect(nome).toMatch(/validacao-do-metodo.*\.md$/); expect(blob!.type).toMatch(/^text\/markdown/);
  });
  it("texto sem número avisa em palavras; repetições ruins não atendem", () => {
    const { container } = render(<ValidacaoDeMetodo />);
    fireEvent.change(screen.getByLabelText(/^Curva de calibração/), { target: { value: "sem números" } });
    expect(screen.getByRole("alert").textContent).toMatch(/Cole a curva/);
    fireEvent.change(screen.getByLabelText(/^Curva de calibração/), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Repetições da mesma amostra"), { target: { value: "90 100 110 95 105 100" } });
    expect(container.querySelector("[data-vereditos]")!.textContent).toMatch(/^Não atende\. Precisão/);
  });
});
