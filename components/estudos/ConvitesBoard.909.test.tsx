// @vitest-environment jsdom
// #909 itens 4 e 5: janela "Pessoas" sempre dentro do board (mesmo para leitor) e com altura limitada / rolagem
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ConvitesBoard, { alturaMaximaNoBoard, deslocamentoDentroDoBoard } from "./ConvitesBoard";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function mockFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url === "/api/estudos/convites") return { ok: true, json: async () => ({ convites: [] }) };
    if (url.endsWith("/membros")) return { ok: true, json: async () => ({ membros: [{ userId: "u1", nome: "Giulia", imagem: null, papel: "dono" }] }) };
    return { ok: true, json: async () => ({ pessoas: [] }) };
  }));
}

describe("#909 item 4 · Pessoas sempre dentro do board", () => {
  it("para o leitor (botão perto da esquerda), o painel abre dentro do board e não vaza à esquerda", () => {
    // board de 0..1200; botão Pessoas do leitor em left=220; painel de 384px
    const dx = deslocamentoDentroDoBoard({ left: 220, width: 96 }, 384, { left: 0, right: 1200 });
    expect(dx).toBe(0);
    expect(220 + dx).toBeGreaterThanOrEqual(8);
    expect(220 + dx + 384).toBeLessThanOrEqual(1192);
  });

  it("quando o botão está perto da borda direita ou em tela estreita (celular), desloca para caber inteiro", () => {
    // tela média: board 0..700, botão em left=500, painel 384 → precisa recuar para 700 - 8 - 384 = 308
    const dxMedio = deslocamentoDentroDoBoard({ left: 500, width: 96 }, 384, { left: 0, right: 700 });
    expect(500 + dxMedio).toBe(308);
    expect(500 + dxMedio + 384).toBeLessThanOrEqual(692);

    // celular 375px: botão em left=12, painel 359 → encaixa em left=8
    const dxCelular = deslocamentoDentroDoBoard({ left: 12, width: 96 }, 359, { left: 0, right: 375 });
    expect(12 + dxCelular).toBeGreaterThanOrEqual(8);
    expect(12 + dxCelular + 359).toBeLessThanOrEqual(367);
  });

  it("no DOM para leitor, abre alinhado à esquerda (sem right-0) e fica dentro dos limites do [data-board-raiz]", async () => {
    mockFetch();
    const { container } = render(
      <div data-board-raiz>
        <ConvitesBoard boardId="b1" dono={false} abrir={vi.fn()} />
      </div>,
    );
    const board = container.querySelector("[data-board-raiz]") as HTMLElement;
    const botao = screen.getByRole("button", { name: /pessoas/i });
    const wrap = botao.parentElement as HTMLElement;
    vi.spyOn(board, "getBoundingClientRect").mockReturnValue({ left: 60, top: 0, right: 1260, bottom: 680, width: 1200, height: 680, x: 60, y: 0, toJSON: () => ({}) });
    vi.spyOn(wrap, "getBoundingClientRect").mockReturnValue({ left: 260, top: 12, right: 356, bottom: 48, width: 96, height: 36, x: 260, y: 12, toJSON: () => ({}) });

    fireEvent.click(botao);
    await screen.findByText("Giulia");
    const painel = container.querySelector("[data-painel-pessoas]") as HTMLElement;
    expect(painel.className).toContain("left-0");
    expect(painel.className).not.toContain("right-0");
    expect(Number.parseInt(painel.style.left, 10)).toBe(0);
  });
});

describe("#909 item 5 · Pessoas com altura máxima e rolagem na frente da legenda", () => {
  it("calcula altura máxima que cabe abaixo do botão dentro do board", () => {
    expect(alturaMaximaNoBoard(56, 620)).toBe(548);
    expect(alturaMaximaNoBoard(56, 150)).toBe(160);
    expect(alturaMaximaNoBoard(600, 600)).toBeUndefined();
  });

  it("aplica maxHeight, overflow-auto e z-index alto no painel aberto", async () => {
    mockFetch();
    const { container } = render(
      <div data-board-raiz>
        <ConvitesBoard boardId="b1" dono abrir={vi.fn()} />
      </div>,
    );
    const board = container.querySelector("[data-board-raiz]") as HTMLElement;
    const botao = screen.getByRole("button", { name: /pessoas/i });
    const wrap = botao.parentElement as HTMLElement;
    vi.spyOn(board, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 1200, bottom: 540, width: 1200, height: 540, x: 0, y: 0, toJSON: () => ({}) });
    vi.spyOn(wrap, "getBoundingClientRect").mockReturnValue({ left: 420, top: 12, right: 516, bottom: 48, width: 96, height: 36, x: 420, y: 12, toJSON: () => ({}) });

    fireEvent.click(botao);
    await screen.findByText("Giulia");
    const painel = container.querySelector("[data-painel-pessoas]") as HTMLElement;
    expect(painel.className).toContain("overflow-auto");
    expect(painel.className).toContain("z-[110]");
    expect(Number.parseInt(painel.style.maxHeight, 10)).toBeLessThanOrEqual(540 - 48);
  });
});
