// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ComandosDaPessoa } from "./ComandosDaPessoa";
import { lerComandos } from "@/lib/chat/comandos";
import type { Armazem } from "@/lib/chat/threads";

const armazem = (): Armazem => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } }; };

describe("comandos de barra na tela", () => {
  it("mostra os de fábrica, guarda um novo e apaga", () => {
    const a = armazem();
    render(<ComandosDaPessoa armazem={a} />);
    expect(screen.getByText("Comandos de barra (4)")).toBeTruthy();
    const guardar = screen.getByRole("button", { name: "Guardar comando" }) as HTMLButtonElement;
    expect(guardar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Tradução" } });
    fireEvent.change(screen.getByLabelText("O que ele pede"), { target: { value: "Traduza: {texto}" } });
    fireEvent.click(guardar);
    expect(screen.getByRole("status").textContent).toBe("Guardado: /traducao");
    expect(lerComandos(a).find((c) => c.nome === "traducao")?.pedido).toBe("Traduza: {texto}");
    fireEvent.click(screen.getByRole("button", { name: "Apagar o comando resumo" }));
    expect(lerComandos(a).some((c) => c.nome === "resumo")).toBe(false);
    expect(screen.getByText("Comandos de barra (4)")).toBeTruthy();
  });
});
