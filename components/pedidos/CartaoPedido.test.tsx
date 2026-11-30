// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import CartaoPedido from "./CartaoPedido";

afterEach(cleanup);
const C = { slug: "solana-basico", titulo: "Solana básico", descricao: "do zero", nicho: "blockchain", status: "aberto", apoios: 3, autor: "Ana", quest: null };

describe("<CartaoPedido />", () => {
  it("título, quantos pedem, quem pediu, 'aguardando trilha' e o link do Marketplace", () => {
    render(<CartaoPedido c={C} />);
    expect(screen.getByText("Solana básico")).toBeTruthy();
    expect(screen.getByText("3 pedindo")).toBeTruthy();
    expect(screen.getByText(/Ana/)).toBeTruthy();
    expect(screen.getByText("aguardando trilha")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Ver no Marketplace/ }).getAttribute("href")).toBe("/research-lab?tab=sala-de-estudos&aba=marketplace&pedido=solana-basico");
    expect(screen.queryByRole("button", { name: /Apoiar/ })).toBeNull();
  });
  it("com trilha mostra o nome; com onApoiar mostra o botão", () => {
    const f = vi.fn();
    render(<CartaoPedido c={{ ...C, quest: "Solana Blockchain Basics" }} onApoiar={f} />);
    expect(screen.getByText("Solana Blockchain Basics")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Apoiar/ }));
    expect(f).toHaveBeenCalled();
  });
  it("já apoiando → botão diz 'Apoiando' e fica desligado", () => {
    render(<CartaoPedido c={C} onApoiar={() => {}} apoiando />);
    expect((screen.getByRole("button", { name: /Apoiando/ }) as HTMLButtonElement).disabled).toBe(true);
  });
});
