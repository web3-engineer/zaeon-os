// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
afterEach(cleanup);

const abrir = vi.hoisted(() => vi.fn());
vi.mock("@/lib/chat/conversasNav", () => ({ abrirEstudo: abrir }));
import CardEstudoChat from "./CardEstudoChat";

describe("CardEstudoChat", () => {
  it("mostra título e abre o estudo", () => {
    render(<CardEstudoChat estudo={{ estudoId: "e1", titulo: "Anatomia", acao: "criado" }} />);
    expect(screen.getByText("Anatomia")).toBeTruthy();
    expect(screen.getByText("Estudo criado")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Abrir o estudo" }));
    expect(abrir).toHaveBeenCalledWith("e1");
  });
  it("já tem estudo", () => {
    render(<CardEstudoChat estudo={{ estudoId: "e1", titulo: "Anatomia", acao: "criado", motivo: "ja_tem_estudo" }} />);
    expect(screen.getByText("Esta conversa já está no estudo Anatomia.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Abrir o estudo" }));
    expect(abrir).toHaveBeenCalledWith("e1");
  });
  it("movido e motivo", () => {
    const { rerender } = render(<CardEstudoChat estudo={{ estudoId: "e1", titulo: "Anatomia", acao: "movido", licao: "Ossos" }} />);
    expect(screen.getByText("Vou salvar em Ossos")).toBeTruthy();
    rerender(<CardEstudoChat estudo={{ estudoId: "e1", titulo: "Anatomia", acao: "movido", motivo: "licao_nao_encontrada" }} />);
    expect(screen.getByText(/não achei essa lição/i)).toBeTruthy();
  });
});
