// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import TriagemDeIssues from "./TriagemDeIssues";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe("triagem de issues, na tela", () => {
  it("começa fechada; a lista vira prioridades, faltas e duplicadas, e baixa em Markdown", () => {
    let blob: Blob | null = null; URL.createObjectURL = ((b: Blob) => { blob = b; return "blob:x"; }) as never; URL.revokeObjectURL = (() => {}) as never;
    let nome = ""; vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { nome = this.download; });
    const { container } = render(<TriagemDeIssues />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText("Lista de issues"), { target: { value: "#12 App crasha ao abrir o estudo no Safari\n#15 Crash ao abrir estudo no Safari\n#20 Adicionar exportação para PDF\n#21 Como faço para mudar o idioma?" } });
    expect(screen.getByRole("status").textContent).toBe("Li 4 issues: 2 defeitos, 1 pedido de função, 1 pergunta. 1 parece repetida.");
    expect(container.querySelector("[data-duplicadas]")!.textContent).toBe("#12 parece a mesma de #15");
    expect(container.querySelector("[data-prioridade=alta]")!.textContent).toContain("#12 App crasha ao abrir o estudo no Safari (Defeito). Fala em \"crasha\".Não tem descrição, só o título."); expect(container.querySelector("[data-prioridade=alta]")!.textContent).not.toContain("#15");
    expect(container.querySelector("[data-prioridade=media]")!.textContent).toContain("#20"); expect(container.querySelector("[data-prioridade=baixa]")!.textContent).toContain("#21");
    fireEvent.click(screen.getByRole("button", { name: "Baixar em Markdown" })); expect(nome).toMatch(/triagem-de-issues.*\.md$/); expect(blob!.type).toMatch(/^text\/markdown/);
  });
  it("texto que não é lista avisa em palavras", () => {
    render(<TriagemDeIssues />); fireEvent.change(screen.getByLabelText("Lista de issues"), { target: { value: "[]" } });
    expect(screen.getByRole("alert").textContent).toMatch(/Não reconheci nenhuma issue/);
  });
});
