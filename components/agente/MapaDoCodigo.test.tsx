// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import MapaDoCodigo from "./MapaDoCodigo";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe("mapa do código, na tela", () => {
  it("começa fechado; a lista colada vira o mapa, com o resumo e o download", () => {
    let blob: Blob | null = null; URL.createObjectURL = ((b: Blob) => { blob = b; return "blob:x"; }) as never; URL.revokeObjectURL = (() => {}) as never;
    let nome = ""; vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { nome = this.download; });
    const { container } = render(<MapaDoCodigo />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText("Lista de arquivos"), { target: { value: ["README.md", "lib/a/x.ts", "lib/a/x.test.ts", ...Array.from({ length: 5 }, (_, i) => `lib/b/y${i}.ts`)].join("\n") } });
    expect(screen.getByRole("status").textContent).toBe("Li 8 arquivos em 1 pasta principal. 1 pasta de código não tem nenhum teste.");
    const t = container.querySelector("[data-mapa-texto]")!.textContent!; expect(t).toContain("- `lib/`: 7 arquivos, 1 de teste\n  - `lib/b/`: 5\n  - `lib/a/`: 2 (1 de teste)"); expect(t).toContain("- `lib/b/`\n");
    fireEvent.click(screen.getByRole("button", { name: "Baixar em Markdown" })); expect(nome).toMatch(/mapa-do-codigo.*\.md$/); expect(blob!.type).toMatch(/^text\/markdown/);
  });
  it("texto que não é lista de arquivos avisa em palavras", () => {
    render(<MapaDoCodigo />); fireEvent.change(screen.getByLabelText("Lista de arquivos"), { target: { value: "/etc/passwd\n../fora" } });
    expect(screen.getByRole("alert").textContent).toMatch(/Não reconheci nenhum caminho/);
  });
});
