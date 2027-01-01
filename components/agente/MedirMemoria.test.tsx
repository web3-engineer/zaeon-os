// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import MedirMemoria from "./MedirMemoria";

afterEach(cleanup);
const C = /^Casos, um por linha/;
describe("medição da busca na memória, na tela", () => {
  it("começa fechada e vazia; os casos viram as medidas e a lista do que falhou, e K muda a conta", () => {
    const { container } = render(<MedirMemoria />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText(C), { target: { value: "boa; a; a\nmeia; a b; a x b\nruim; c;\nsolta" } });
    expect(screen.getByRole("status").textContent).toBe("3 casos medidos, olhando os 5 primeiros resultados.");
    const v = (n: string) => container.querySelector(`[data-medida="${n}"]`)!.textContent; expect(v("Acerto")).toBe("66,7%"); expect(v("Cobertura")).toBe("66,7%"); expect(v("Posição")).toBe("0,667");
    expect(container.querySelector("[data-avisos]")!.textContent).toBe("1 caso não trouxe resultado nenhum.Linha 4 ficou de fora: faltam os campos; use pergunta; esperado; devolvido."); expect([...container.querySelectorAll("[data-piores] li")].map((l) => l.textContent)).toEqual(["ruim: faltou c; nenhum esperado voltou."]);
    fireEvent.change(screen.getByLabelText("Quantos primeiros resultados olhar"), { target: { value: "2" } }); expect(v("Cobertura")).toBe("50%"); expect([...container.querySelectorAll("[data-piores] li")].map((l) => l.textContent)).toEqual(["ruim: faltou c; nenhum esperado voltou.", "meia: faltou b; o primeiro esperado veio na posição 1."]);
    fireEvent.change(screen.getByLabelText(C), { target: { value: "boa; a; a" } }); expect(container.textContent).toContain("Todos os casos trouxeram tudo o que era esperado.");
  });
  it("texto que não é caso avisa em palavras", () => {
    render(<MedirMemoria />); fireEvent.change(screen.getByLabelText(C), { target: { value: "nada aqui" } }); expect(screen.getByRole("alert").textContent).toMatch(/^Não reconheci nenhum caso/);
  });
});
