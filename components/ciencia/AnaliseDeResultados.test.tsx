// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import AnaliseDeResultados from "./AnaliseDeResultados";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe("análise de resultados, na tela", () => {
  it("vazio só pede a tabela; o exemplo preenche e mostra grupos, gráfico, comparação e avisos fechados", () => {
    const { container } = render(<AnaliseDeResultados />);
    expect(container.querySelector("table")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Usar uma tabela de exemplo" }));
    expect(screen.getByRole("rowheader", { name: "controle" })).toBeTruthy(); expect(screen.getByRole("rowheader", { name: "tratamento" })).toBeTruthy();
    expect(container.querySelector("img")!.getAttribute("alt")).toMatch(/média de controle, tratamento/);
    expect(container.querySelector("[data-comparacoes]")!.textContent).toMatch(/tratamento ficou .* acima de controle .*passa no teste a 5%/);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("button", { name: "Usar uma tabela de exemplo" })).toBeNull();
  });
  it("tabela sem número avisa em palavras; baixar entrega o relatório em Markdown", () => {
    let blob: Blob | null = null; URL.createObjectURL = ((b: Blob) => { blob = b; return "blob:x"; }) as never; URL.revokeObjectURL = (() => {}) as never;
    let nome = ""; vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { nome = this.download; });
    render(<AnaliseDeResultados />);
    const caixa = screen.getByRole("textbox");
    fireEvent.change(caixa, { target: { value: "nome;cor\nana;azul" } });
    expect(screen.getByRole("alert").textContent).toMatch(/coluna de números/);
    fireEvent.change(caixa, { target: { value: "a;b\n1;4\n2;5\n3;6\n2;5\n1;4" } });
    fireEvent.click(screen.getByRole("button", { name: "Baixar o relatório" }));
    expect(nome).toMatch(/analise-dos-resultados.*\.md$/); expect(blob!.type).toMatch(/^text\/markdown/);
  });
});
