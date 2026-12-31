// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import DicaDoErro from "./DicaDoErro";

afterEach(cleanup);
const ERRO = 'Traceback (most recent call last):\n  File "<exec>", line 2, in soma\nNameError: name \'c\' is not defined';
describe("dica do erro, na prática", () => {
  it("sem erro não aparece; mostra o nome do erro e solta um degrau por clique, até três; erro novo recomeça", () => {
    const { container, rerender } = render(<DicaDoErro saida="3\ntudo certo" codigo="x" linguagem="python" />);
    expect(container.querySelector("[data-dica-do-erro]")).toBeNull();
    rerender(<DicaDoErro saida={ERRO} codigo={"def soma(a, b):\n    return a + c\n"} linguagem="python" />);
    expect(screen.getByText("Nome que não existe")).toBeTruthy(); expect(container.querySelectorAll("li")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Quero uma dica" })); expect([...container.querySelectorAll("li")].map((l) => l.textContent)).toEqual(["Olhe a linha 2 do seu código."]);
    fireEvent.click(screen.getByRole("button", { name: "Mais uma dica" })); fireEvent.click(screen.getByRole("button", { name: "Mais uma dica" }));
    expect(container.querySelectorAll("li")).toHaveLength(3); expect(screen.queryByRole("button")).toBeNull(); expect(container.textContent).toContain("A resposta é com você.");
    rerender(<DicaDoErro saida="ZeroDivisionError: division by zero" codigo="x" linguagem="python" />);
    expect(screen.getByText("Divisão por zero")).toBeTruthy(); expect(container.querySelectorAll("li")).toHaveLength(0);
  });
  it("no JavaScript não cita linha (o número que chega não é o do editor)", () => {
    const { container } = render(<DicaDoErro saida="ReferenceError: total is not defined (line 31)" codigo={"const a = 1;\n"} linguagem="javascript" />);
    fireEvent.click(screen.getByRole("button", { name: "Quero uma dica" })); expect(container.querySelector("li")!.textContent).toBe("A mensagem não diz a linha: leia o erro de baixo para cima, a última linha é a que explica.");
  });
});
