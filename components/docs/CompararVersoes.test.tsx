// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import CompararVersoes from "./CompararVersoes";

afterEach(cleanup);
const A = "Introdução ao tema.\n\nO método usa doze participantes e um grupo.\n\nParágrafo que vai sair inteiro daqui.";
const B = "Introdução ao tema.\n\nO método usa quarenta participantes e um grupo.\n\nLimitações: a amostra é pequena.";
const poe = (r: RegExp, v: string) => fireEvent.change(screen.getByLabelText(r), { target: { value: v } });
describe("comparar versões, na tela", () => {
  it("começa fechada e vazia; mostra reescrito, retirado e novo; iguais só quando pedido", () => {
    const { container } = render(<CompararVersoes />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    poe(/^Versão anterior/, A); poe(/^Versão nova/, A);
    expect(screen.getByRole("status").textContent).toBe("As duas versões têm o mesmo texto. Palavras: 17 antes, 17 depois (0)."); expect(container.querySelector("[data-blocos]")).toBeNull();
    poe(/^Versão nova/, B);
    expect(screen.getByRole("status").textContent).toBe("1 parágrafo reescrito, 1 novo, 1 retirado, 1 igual. Palavras: 17 antes, 16 depois (-1).");
    const itens = () => [...container.querySelectorAll("[data-blocos] li")].map((l) => `${l.getAttribute("data-tipo")}|${l.textContent}`);
    expect(itens()).toEqual(["mudou|ReescritoO método usa doze quarenta participantes e um grupo.", "saiu|RetiradoParágrafo que vai sair inteiro daqui.", "novo|NovoLimitações: a amostra é pequena."]);
    expect(container.querySelector("[data-tipo=mudou] del")!.textContent).toBe("doze"); expect(container.querySelector("[data-tipo=mudou] ins")!.textContent).toBe("quarenta");
    fireEvent.click(screen.getByLabelText(/^Mostrar também/)); expect(itens()[0]).toBe("igual|Introdução ao tema."); expect(itens()).toHaveLength(4);
  });
});
