// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import GenteDoEstudo from "./GenteDoEstudo";
import type { GenteEstudo } from "@/lib/estudo/gente";

afterEach(cleanup);
const p = (userId: string, nome: string): GenteEstudo => ({ userId, nome, imagem: null, papel: "editor" });

describe("GenteDoEstudo", () => {
  it("ninguém além de mim: não mostra nada", () => {
    const { container } = render(<GenteDoEstudo gente={[]} online={new Set()} naoLidas={{}} podeConversar onAbrir={vi.fn()} />);
    expect(container.innerHTML).toBe("");
  });
  it("até 5 fotos e o resto em +N", () => {
    const gente = ["A", "B", "C", "D", "E", "F", "G"].map((n, i) => p(`u${i}`, n));
    render(<GenteDoEstudo gente={gente} online={new Set()} naoLidas={{}} podeConversar onAbrir={vi.fn()} />);
    expect(screen.getAllByRole("button")).toHaveLength(5);
    expect(screen.getByText("+2").getAttribute("title")).toBe("F, G");
  });
  it("online ganha a bolinha; não lidas ganham o selo; clicar abre a conversa com ela", () => {
    const onAbrir = vi.fn();
    render(<GenteDoEstudo gente={[p("g", "Giulia"), p("b", "Bia")]} online={new Set(["g"])} naoLidas={{ g: 3 }} podeConversar onAbrir={onAbrir} />);
    const giulia = screen.getByRole("button", { name: "Conversar com Giulia (online), 3 mensagens novas" });
    expect(giulia.querySelector("[data-online]")).not.toBeNull();
    expect(giulia.querySelector("[data-nao-lidas]")?.textContent).toBe("3");
    expect(screen.getByRole("button", { name: "Conversar com Bia" }).querySelector("[data-online]")).toBeNull();
    fireEvent.click(giulia);
    expect(onAbrir).toHaveBeenCalledWith("g");
  });
  it("Mensagens desligadas: a foto só mostra o nome e não abre nada", () => {
    const onAbrir = vi.fn();
    render(<GenteDoEstudo gente={[p("g", "Giulia")]} online={new Set()} naoLidas={{}} podeConversar={false} onAbrir={onAbrir} />);
    fireEvent.click(screen.getByRole("button", { name: "Giulia" }));
    expect(onAbrir).not.toHaveBeenCalled();
  });
});
