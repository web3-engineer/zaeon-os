// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ConfigEmCamadas from "./ConfigEmCamadas";

afterEach(cleanup);
const poe = (v: string) => fireEvent.change(screen.getByLabelText(/^Camadas:/), { target: { value: v } });
describe("configuração em camadas, na tela", () => {
  it("começa fechada e vazia; mostra valor final, origem, trava e tentativa barrada; erros e vazio têm aviso", () => {
    const { container } = render(<ConfigEmCamadas />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    poe("[global]\nmodelo = local\n!limite = 100\n[pessoa]\nmodelo = rapido\nlimite = 9999");
    expect(screen.getByRole("status").textContent).toBe("2 ajustes em 2 camadas: global > pessoa. 1 tentativa barrada por trava.");
    expect([...container.querySelectorAll("[data-ajuste=limite] > *")].map((c) => c.textContent)).toEqual(["limite", "100", "global", "Travado por global. Barrou pessoa (9999)."]); expect([...container.querySelectorAll("[data-ajuste=modelo] > *")].map((c) => c.textContent)).toEqual(["modelo", "rapido", "pessoa", "Sem trava."]);
    poe("[a]\nx = 1"); expect(screen.getByRole("status").textContent).toBe("1 ajuste em 1 camada: a. Nenhuma tentativa barrada.");
    poe("x = 1"); expect(screen.getByRole("alert").textContent).toMatch(/^Não li nenhum ajuste/); expect(container.querySelector("[data-erros]")!.textContent).toContain("fora de uma camada");
  });
});
