// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import MemoriaDoProjeto from "./MemoriaDoProjeto";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const LOG = "@@a1|2026-12-30|Ana|feat(chat): adiciona regras\n3\t1\tlib/agent/pref.ts\n\n@@a2|2026-12-29|Ana|fix(chat): corrige o rótulo\n1\t1\tlib/agent/pref.ts\n";
describe("memória do projeto, na tela", () => {
  it("começa fechada, mostra o comando e copia; saída colada vira o texto, sem nome de pessoa", async () => {
    const escrito: string[] = []; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => { escrito.push(t); } } });
    const { container } = render(<MemoriaDoProjeto />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(container.querySelector("pre")!.textContent).toContain("git log -n 400"); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Copiar o comando" })); await waitFor(() => expect(container.textContent).toContain("Comando copiado.")); expect(escrito[0]).toContain("--numstat");
    fireEvent.change(screen.getByLabelText("Saída do comando"), { target: { value: LOG } });
    expect(screen.getByRole("status").textContent).toBe("Li 2 commits, de 2026-12-29 a 2026-12-30.");
    const t = container.querySelector("[data-memoria-texto]")!.textContent!; expect(t).toContain("Siga o formato `tipo(escopo): assunto`; 100% dos commits usam."); expect(t).toContain("- `lib/agent/pref.ts`: 2 vezes"); expect(t).not.toContain("Ana");
    fireEvent.click(screen.getByRole("button", { name: "Copiar o texto" })); await waitFor(() => expect(escrito.length).toBe(2)); expect(escrito[1]).toBe(t);
  });
  it("texto que não é a saída do comando avisa em palavras; baixar entrega Markdown", () => {
    let blob: Blob | null = null; URL.createObjectURL = ((b: Blob) => { blob = b; return "blob:x"; }) as never; URL.revokeObjectURL = (() => {}) as never;
    let nome = ""; vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { nome = this.download; });
    render(<MemoriaDoProjeto />);
    fireEvent.change(screen.getByLabelText("Saída do comando"), { target: { value: "commit abc\nAuthor: x" } });
    expect(screen.getByRole("alert").textContent).toMatch(/Não reconheci nenhum commit/);
    fireEvent.change(screen.getByLabelText("Saída do comando"), { target: { value: LOG } });
    fireEvent.click(screen.getByRole("button", { name: "Baixar em Markdown" })); expect(nome).toMatch(/memoria-do-projeto.*\.md$/); expect(blob!.type).toMatch(/^text\/markdown/);
  });
});
