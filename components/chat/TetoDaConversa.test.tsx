// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SimDoTeto, TETO_MAXIMO, TetoDaConversa, guardarTeto, lerTeto, passouDoTeto } from "./TetoDaConversa";
import type { Armazem } from "@/lib/chat/threads";

const armazem = (): Armazem => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } }; };

describe("teto de gasto da conversa", () => {
  it("guarda, limita, apaga com vazio e diz quando passou", () => {
    const a = armazem();
    expect(lerTeto(a)).toBe(0); expect(passouDoTeto(a, 10_000_000)).toBe(false);
    expect(guardarTeto(a, 10_000)).toBe(10_000);
    expect(passouDoTeto(a, 31_000)).toBe(false); expect(passouDoTeto(a, 32_000)).toBe(true);
    expect(guardarTeto(a, 9e12)).toBe(TETO_MAXIMO);
    expect(guardarTeto(a, NaN)).toBe(0); expect(lerTeto(a)).toBe(0);
    a.setItem("zaeon.chat.teto.v1", "abc"); expect(lerTeto(a)).toBe(0);
  });
  it("na tela: define o teto e mostra os avisos de metade e de teto atingido", () => {
    const a = armazem();
    const { rerender } = render(<TetoDaConversa armazem={a} letras={16_000} />);
    expect(screen.getByText("Teto de gasto")).toBeTruthy();
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "10" } });
    expect(lerTeto(a)).toBe(10_000);
    expect(screen.getByText("Teto de gasto: 10 mil tokens, 50% usados")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Metade do teto usada (50%).");
    rerender(<TetoDaConversa armazem={a} letras={40_000} />);
    expect(screen.getByRole("status").textContent).toBe("O teto de 10 mil tokens foi atingido.");
  });
  it("a faixa do sim chama o que foi escolhido", () => {
    const enviar = vi.fn(), desistir = vi.fn();
    render(<SimDoTeto aoEnviar={enviar} aoDesistir={desistir} />);
    fireEvent.click(screen.getByRole("button", { name: "Enviar mesmo assim" })); fireEvent.click(screen.getByRole("button", { name: "Não enviar" }));
    expect(enviar).toHaveBeenCalledTimes(1); expect(desistir).toHaveBeenCalledTimes(1);
  });
});
