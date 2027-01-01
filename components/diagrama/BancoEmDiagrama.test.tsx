// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import BancoEmDiagrama from "./BancoEmDiagrama";

afterEach(cleanup);
describe("banco de dados em diagrama, na tela", () => {
  it("começa fechado e vazio; desenha, lista as ligações, avisa o que ficou de fora e copia em Mermaid", async () => {
    const escrever = vi.fn(async () => {}); Object.defineProperty(navigator, "clipboard", { value: { writeText: escrever }, configurable: true });
    const { container } = render(<BancoEmDiagrama />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.getByRole("status").textContent).toBe("Nenhuma tabela lida ainda.");
    const desenhar = screen.getByRole("button", { name: "Desenhar" }) as HTMLButtonElement, copiar = screen.getByRole("button", { name: "Copiar em Mermaid" }) as HTMLButtonElement; expect(desenhar.disabled).toBe(true); expect(copiar.disabled).toBe(true); expect(container.querySelector("[data-desenho]")).toBeNull();
    const caixa = screen.getByLabelText("Comandos SQL de criação de tabela");
    fireEvent.change(caixa, { target: { value: "select 1;" } }); fireEvent.click(desenhar); expect(container.querySelector("[aria-live]")!.textContent).toBe("Não achei nenhuma criação de tabela neste texto."); expect(container.querySelector("[data-desenho]")).toBeNull();
    fireEvent.change(caixa, { target: { value: "create table a (id int primary key); create table b (id int, a_id int references a(id), c_id int references c(id)); drop table z;" } }); fireEvent.click(desenhar);
    expect(screen.getByRole("status").textContent).toBe("2 tabelas, 4 colunas e 1 ligação."); expect(container.querySelector("[aria-live]")!.textContent).toBe("");
    expect([...container.querySelectorAll("[data-avisos] li")].map((l) => l.textContent)).toEqual(["1 comando ficou de fora: só a criação de tabelas e as chaves estrangeiras são lidas.", "A ligação de b.c_id para c ficou de fora: uma das tabelas não está no texto."]);
    expect([...container.querySelectorAll("[data-ligacoes] li")].map((l) => l.textContent)).toEqual(["b.a_id aponta para a"]);
    const img = container.querySelector("[data-desenho]") as HTMLImageElement; expect(img.alt).toBe("Diagrama do banco: 2 tabelas, 4 colunas e 1 ligação."); expect(decodeURIComponent(img.src)).toContain("<svg xmlns");
    fireEvent.click(copiar); await waitFor(() => expect(container.querySelector("[aria-live]")!.textContent).toBe("Copiado em Mermaid.")); expect(escrever).toHaveBeenCalledWith(expect.stringContaining('b }o--|| a : "a_id"'));
  });
});
