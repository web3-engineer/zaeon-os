// @vitest-environment jsdom
// #901 itens 15 e 16: de quem é o board aberto; a lista própria com o visual da Zaeon
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import SeletorBoards, { nomeDoDono, opcoesDoSeletor } from "./SeletorBoards";

afterEach(() => { cleanup(); });
const meu = { id: "b-meu", titulo: "Meus estudos", papel: "dono" as const, donoId: "eu" };
const daGiulia = { id: "b-giu", titulo: "Meus estudos", papel: "leitor" as const, donoId: "giu" };
const compartilhados = [{ id: "b-ana", titulo: "Biologia celular", donoNome: "Ana" }];

describe("15. de quem é o board", () => {
  it("o dono vê só o título", () => {
    render(<SeletorBoards board={meu} compartilhados={compartilhados} presentes={[]} onAbrir={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Board aberto: Meus estudos" })).toBeTruthy();
  });
  it("quem foi convidada vê de quem é (pela lista de compartilhados ou por quem está no board)", () => {
    render(<SeletorBoards board={daGiulia} compartilhados={[{ id: "b-giu", titulo: "Meus estudos", donoNome: "Giulia" }]} presentes={[]} onAbrir={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Board aberto: Meus estudos — de Giulia" })).toBeTruthy();
    expect(nomeDoDono(daGiulia, [], [{ id: "giu", nome: "Giulia F." }])).toBe("Giulia F.");
    expect(nomeDoDono(daGiulia, [], [])).toBe("outra pessoa");
  });
  it("na lista da convidada, o board dela é \"(o meu)\" e o aberto diz de quem é", () => {
    const os = opcoesDoSeletor(daGiulia, compartilhados, "Giulia");
    expect(os.map((o) => [o.id, o.titulo, o.dono])).toEqual([[null, "Meus estudos (o meu)", undefined], ["b-giu", "Meus estudos", "Giulia"], ["b-ana", "Biologia celular", "Ana"]]);
  });
});

describe("16. lista própria", () => {
  it("abre com Meu board e Compartilhados comigo, ✓ no aberto; escolher outro abre ele", () => {
    const onAbrir = vi.fn();
    render(<SeletorBoards board={meu} compartilhados={compartilhados} presentes={[]} onAbrir={onAbrir} />);
    fireEvent.click(screen.getByRole("button", { name: /Board aberto/ }));
    expect(screen.getByText("Meu board")).toBeTruthy();
    expect(screen.getByText("Compartilhados comigo")).toBeTruthy();
    expect(screen.getByRole("option", { name: /Meus estudos/ }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("option", { name: /Biologia celular/ }));
    expect(onAbrir).toHaveBeenCalledWith("b-ana");
    expect(screen.queryByRole("listbox")).toBeNull();
  });
  it("a convidada volta para o próprio board pelo (o meu)", () => {
    const onAbrir = vi.fn();
    render(<SeletorBoards board={daGiulia} compartilhados={[]} presentes={[{ id: "giu", nome: "Giulia" }]} onAbrir={onAbrir} />);
    fireEvent.click(screen.getByRole("button", { name: /Board aberto/ }));
    fireEvent.click(screen.getByRole("option", { name: /o meu/ }));
    expect(onAbrir).toHaveBeenCalledWith(null);
  });
  it("teclado: ↓ abre, ↓ anda, Enter escolhe; Esc fecha sem escolher", () => {
    const onAbrir = vi.fn();
    render(<SeletorBoards board={meu} compartilhados={compartilhados} presentes={[]} onAbrir={onAbrir} />);
    const botao = screen.getByRole("button", { name: /Board aberto/ });
    fireEvent.keyDown(botao, { key: "ArrowDown" });
    const lista = screen.getByRole("listbox");
    fireEvent.keyDown(lista, { key: "ArrowDown" });
    fireEvent.keyDown(lista, { key: "Enter" });
    expect(onAbrir).toHaveBeenCalledWith("b-ana");
    fireEvent.keyDown(botao, { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onAbrir).toHaveBeenCalledTimes(1);
  });
  it("fecha ao clicar fora", () => {
    render(<><SeletorBoards board={meu} compartilhados={compartilhados} presentes={[]} onAbrir={vi.fn()} /><div data-testid="fora" /></>);
    fireEvent.click(screen.getByRole("button", { name: /Board aberto/ }));
    fireEvent.pointerDown(screen.getByTestId("fora"));
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
