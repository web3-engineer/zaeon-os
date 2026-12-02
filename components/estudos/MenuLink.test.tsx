// @vitest-environment jsdom
// #901 itens 12 e 14: o menu "Link" fecha ao clicar fora / Esc / depois de copiar; responde na hora e não falha calado
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import MenuLink, { AVISO_LINK_MS } from "./MenuLink";

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const LINK = "https://zaeon.com.br/research-lab?board=b&convite=tok";
function clipboard(ok: boolean) {
  const writeText = vi.fn(async () => { if (!ok) throw new Error("NotAllowedError"); });
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  return writeText;
}

describe("12. menu Link que fecha", () => {
  it("fecha ao clicar fora (mesmo num lugar que para a propagação) e com Esc", () => {
    render(<><MenuLink convidar={vi.fn()} /><div data-testid="fora" onPointerDown={(e) => e.stopPropagation()} /></>);
    const link = screen.getByRole("button", { name: /Link/ });
    fireEvent.click(link);
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.pointerDown(screen.getByTestId("fora"));
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(link);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("14. Copiar link", () => {
  it("mostra Gerando link… na hora, trava os botões e não cria um segundo link", async () => {
    clipboard(true);
    let soltar: (v: string) => void = () => {};
    const convidar = vi.fn(() => new Promise<string>((r) => { soltar = r; }));
    render(<MenuLink convidar={convidar} />);
    fireEvent.click(screen.getByRole("button", { name: /Link/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Copiar link de leitura" }));
    expect(screen.getByRole("menuitem", { name: "Gerando link…" })).toBeTruthy();
    expect((screen.getByRole("menuitem", { name: "Copiar link de edição" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("menuitem", { name: "Gerando link…" }));
    expect(convidar).toHaveBeenCalledTimes(1);
    await act(async () => { soltar(LINK); });
  });
  it("copiado: fecha o menu e o aviso some depois de um tempo", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const writeText = clipboard(true);
    render(<MenuLink convidar={vi.fn(async () => LINK)} />);
    fireEvent.click(screen.getByRole("button", { name: /Link/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Copiar link de edição" }));
    expect(await screen.findByText("Link de edição copiado — vale 7 dias.")).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(LINK);
    expect(screen.queryByRole("menu")).toBeNull();
    await act(async () => { vi.advanceTimersByTime(AVISO_LINK_MS + 100); });
    expect(screen.queryByText("Link de edição copiado — vale 7 dias.")).toBeNull();
  });
  it("se o navegador recusar a cópia, o link fica num campo inteiro, com Copiar, até fechar", async () => {
    clipboard(false);
    render(<MenuLink convidar={vi.fn(async () => LINK)} />);
    fireEvent.click(screen.getByRole("button", { name: /Link/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Copiar link de leitura" }));
    const campo = await screen.findByRole("textbox", { name: "Link de leitura" }) as HTMLInputElement;
    expect(campo.value).toBe(LINK);
    expect(campo.readOnly).toBe(true);
    const writeText = clipboard(true);
    fireEvent.click(screen.getByRole("button", { name: "Copiar" }));
    expect(await screen.findByText("Link de leitura copiado — vale 7 dias.")).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(LINK);
  });
  it("sem link (o pedido falhou): fecha o menu e avisa que pode tentar de novo", async () => {
    render(<MenuLink convidar={vi.fn(async () => null)} />);
    fireEvent.click(screen.getByRole("button", { name: /Link/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Copiar link de edição" }));
    expect(await screen.findByText("Não consegui gerar o link agora. Tente de novo.")).toBeTruthy();
    expect(screen.queryByRole("menu")).toBeNull();
  });
  it("se o pedido lançar erro, não fica preso em Gerando link… (revisão do #903)", async () => {
    render(<MenuLink convidar={vi.fn(async () => { throw new Error("rede"); })} />);
    fireEvent.click(screen.getByRole("button", { name: /Link/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Copiar link de leitura" }));
    expect(await screen.findByText("Não consegui gerar o link agora. Tente de novo.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Link/ }));
    expect(screen.getByRole("menuitem", { name: "Copiar link de leitura" })).toBeTruthy();
  });
  it("Esc devolve o foco pro botão Link (revisão do #903)", () => {
    render(<MenuLink convidar={vi.fn()} />);
    const link = screen.getByRole("button", { name: /Link/ });
    fireEvent.click(link);
    screen.getByRole("menuitem", { name: "Copiar link de edição" }).focus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.activeElement).toBe(link);
  });
});
