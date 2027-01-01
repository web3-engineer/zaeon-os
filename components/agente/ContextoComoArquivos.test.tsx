// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ContextoComoArquivos from "./ContextoComoArquivos";

afterEach(cleanup);
const arq = (nome: string, texto: string, tamanho?: number) => { const f = new File([texto], nome, { type: "text/plain" }); Object.defineProperty(f, "text", { value: async () => texto }); if (tamanho) Object.defineProperty(f, "size", { value: tamanho }); return f; };
const roda = (c: string) => { fireEvent.change(screen.getByLabelText(/^Comando, na pasta/), { target: { value: c } }); fireEvent.click(screen.getByRole("button", { name: "Rodar" })); };
describe("contexto como arquivos, na tela", () => {
  it("começa fechado e sem terminal; arquivos escolhidos viram árvore e os comandos respondem", async () => {
    const { container } = render(<ContextoComoArquivos />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("button", { name: "Rodar" })).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Arquivos de texto/), { target: { files: [arq("projeto.md", "O prazo é março.\nUsamos Postgres."), arq("ana.md", "Ana cuida do banco."), arq("enorme.bin", "x", 2_000_000)] } });
    await waitFor(() => expect(container.querySelector("[data-recado]")!.textContent).toBe("2 arquivos lidos; 1 ficou de fora (grande demais, repetido ou além do limite)."));
    expect((screen.getByRole("button", { name: "Rodar" }) as HTMLButtonElement).disabled).toBe(true);
    roda("ls"); expect(container.querySelector("[data-saida]")!.textContent).toBe("ana.md\nprojeto.md"); expect((screen.getByLabelText(/^Comando, na pasta/) as HTMLInputElement).value).toBe("");
    roda("grep -i postgres"); expect(screen.getByRole("status").textContent).toBe("/projeto.md:2: Usamos Postgres.");
    roda("cd nada"); expect(screen.getByRole("alert").textContent).toBe("cd: /nada não é uma pasta."); expect(container.querySelector("[data-cwd]")!.textContent).toBe("/");
  });
});
