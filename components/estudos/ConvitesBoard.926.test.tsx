// @vitest-environment jsdom
/** #926 PR 2: a janela do "Compartilhar" do board fecha com Esc e clicando fora (antes só pelo ✕) */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ConvitesBoard from "./ConvitesBoard";

beforeEach(() => { vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ membros: [] })))); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("#926 PR 2 · Compartilhar do board", () => {
  it("fecha com Esc (e o foco volta ao botão) e clicando fora; clicar dentro não fecha", () => {
    render(<div><p>fora</p><ConvitesBoard boardId="b1" dono={false} /></div>);
    const botao = screen.getByRole("button", { name: "Compartilhar" });
    fireEvent.click(botao);
    expect(screen.getByText("Compartilhar board")).toBeTruthy();
    fireEvent.pointerDown(screen.getByText("Compartilhar board"));
    expect(screen.getByText("Compartilhar board")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("Compartilhar board")).toBeNull();
    expect(document.activeElement).toBe(botao);
    fireEvent.click(botao);
    fireEvent.pointerDown(screen.getByText("fora"));
    expect(screen.queryByText("Compartilhar board")).toBeNull();
  });
});
