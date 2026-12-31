// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import VarreduraDeConfig from "./VarreduraDeConfig";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const FALSA = "sk-" + "ant-" + "a1B2".repeat(8);
describe("varredura da configuração, na tela", () => {
  it("começa fechada e sem resultado; configuração limpa tira nota A", () => {
    const { container } = render(<VarreduraDeConfig />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Instruções do agente/), { target: { value: "Peça confirmação antes de apagar." } });
    expect(screen.getByRole("status").textContent).toBe("Nota A (100 de 100). Nenhum dos padrões perigosos conhecidos apareceu."); expect(container.querySelector("[data-achados]")).toBeNull();
  });
  it("mostra gravidade, parte, linha e o que fazer; a chave colada não aparece inteira na tela nem no relatório", async () => {
    let blob: Blob | null = null; URL.createObjectURL = ((b: Blob) => { blob = b; return "blob:x"; }) as never; URL.revokeObjectURL = (() => {}) as never;
    let nome = ""; vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { nome = this.download; });
    const { container } = render(<VarreduraDeConfig />);
    fireEvent.change(screen.getByLabelText(/^Ajustes/), { target: { value: `{"permissions":{"allow":["Bash(*)"]},"env":{"K":"${FALSA}"}}` } });
    fireEvent.change(screen.getByLabelText(/^Servidores MCP/), { target: { value: '{"mcpServers":{"s":{"command":"npx","args":["pacote"]}}}' } });
    expect(screen.getByRole("status").textContent).toBe("Nota F (37 de 100). Não passa: há achado grave.");
    const itens = [...container.querySelectorAll("[data-achados] li")].map((l) => l.textContent ?? "");
    expect(itens.length).toBe(4); expect(itens[0]).toMatch(/^Grave Ajustes, linha 1/); expect(itens.at(-1)).toMatch(/^Leve Ajustes, linha 1Há comandos liberados e nenhuma lista de proibidos\.O que fazer:/);
    expect(itens.some((t) => /^Atenção Servidores MCP, linha 1O servidor "s" baixa "pacote" sem versão fixa/.test(t))).toBe(true);
    const resultado = [...container.querySelectorAll("[role=status], [data-achados]")].map((x) => x.textContent).join(" "); expect(resultado).not.toContain(FALSA); expect(resultado).toContain("sk-a… (39 caracteres)");
    fireEvent.click(screen.getByRole("button", { name: "Baixar o relatório" }));
    expect(nome).toMatch(/varredura-do-agente.*\.md$/); expect(blob!.type).toMatch(/^text\/markdown/);
  });
});
