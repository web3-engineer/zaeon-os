// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import RevisaoDeSeguranca from "./RevisaoDeSeguranca";

afterEach(cleanup);
describe("revisão de segurança, na tela", () => {
  it("começa fechada e vazia; lista os achados por gravidade com linha, categoria, trecho e conserto; código limpo diz que nada apareceu", () => {
    const { container } = render(<RevisaoDeSeguranca />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText("Código"), { target: { value: "const h = md5(senha);\nel.innerHTML = '<b>' + nome;\n" } });
    expect(screen.getByRole("status").textContent).toBe("3 linhas lidas: 2 achados (1 de gravidade alta, 1 média).");
    const itens = [...container.querySelectorAll("[data-achados] li")]; expect(itens.map((l) => l.getAttribute("data-gravidade"))).toEqual(["alta", "media"]);
    expect(itens[0].querySelector("p")!.textContent).toBe("Alta, linha 2. Põe texto na página como HTML: se vier do usuário, vira script (XSS). A03 Injeção"); expect(itens[0].querySelector("pre")!.textContent).toBe("el.innerHTML = '<b>' + nome;"); expect(itens[0].textContent).toContain("Conserto: Use textContent");
    fireEvent.change(screen.getByLabelText("Código"), { target: { value: "el.textContent = nome;" } });
    expect(screen.getByRole("status").textContent).toBe("1 linha lida: nenhum dos 16 padrões apareceu."); expect(container.querySelector("[data-achados]")).toBeNull();
  });
});
