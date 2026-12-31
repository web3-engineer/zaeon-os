// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import LimparRegistro from "./LimparRegistro";

afterEach(cleanup);
const SK = "sk-" + "a1B2".repeat(8); // chave de mentira, montada aqui
describe("limpeza de registro, na tela", () => {
  it("começa fechada e vazia; o registro sai limpo e as caixas mudam o que sai", () => {
    const { container } = render(<LimparRegistro />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    expect((screen.getByLabelText("Chaves e tokens") as HTMLInputElement).checked).toBe(true); expect((screen.getByLabelText("Conteúdo das mensagens (prompts e respostas)") as HTMLInputElement).checked).toBe(false);
    fireEvent.change(screen.getByLabelText("Registro"), { target: { value: `{"prompt":"oi","key":"${SK}"} de ana@exemplo.com em /Users/ana/x` } });
    const limpo = () => container.querySelector("[data-registro-limpo]")!.textContent;
    expect(limpo()).toBe('{"prompt":"oi","key":"[chave 1]"} de [e-mail 1] em /Users/[usuário 1]/x'); expect(screen.getByRole("status").textContent).toBe("Troquei 3 trechos (chaves e tokens: 1; e-mails: 1; nome de usuário em caminho de pasta: 1).");
    fireEvent.click(screen.getByLabelText("E-mails")); fireEvent.click(screen.getByLabelText("Conteúdo das mensagens (prompts e respostas)"));
    expect(limpo()).toBe('{"prompt":"[conteúdo removido: 2 caracteres]","key":"[chave 1]"} de ana@exemplo.com em /Users/[usuário 1]/x');
  });
  it("registro sem nada a tirar diz isso", () => {
    render(<LimparRegistro />); fireEvent.change(screen.getByLabelText("Registro"), { target: { value: "rodada 3 ok" } }); expect(screen.getByRole("status").textContent).toBe("Não achei nada do que a política manda tirar.");
  });
});
