// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AjustesDoTurno } from "./AjustesDoTurno";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("ajustes do turno, na tela", () => {
  it("mostra o que está fora do padrão e avisa a mudança", () => {
    const aoMudar = vi.fn();
    render(<AjustesDoTurno valor={{ esforco: "profundo", semPerguntas: true }} aoMudar={aoMudar} pedido="" sala="pesquisa" />);
    expect(screen.getByText("Ajustes: profundo, sem perguntas")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(aoMudar).toHaveBeenCalledWith({ esforco: "profundo", semPerguntas: false });
    expect((screen.getByRole("button", { name: "O que você faria?" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("o que você faria: pede o plano e mostra os passos, sem rodar nada", async () => {
    const f = vi.fn(async () => ({ ok: true, json: async () => ({ passos: ["Procurar artigos sobre “café”", "Ler o arquivo anexado"], revisoes: 1 }) }));
    vi.stubGlobal("fetch", f);
    render(<AjustesDoTurno valor={{ esforco: "normal", semPerguntas: false }} aoMudar={() => {}} pedido="por que o café tira o sono?" sala="pesquisa" />);
    fireEvent.click(screen.getByRole("button", { name: "O que você faria?" }));
    await waitFor(() => expect(screen.getByText("Ler o arquivo anexado")).toBeTruthy());
    expect(screen.getByText("Depois, até 1 revisão da resposta.")).toBeTruthy();
    expect(JSON.parse((f.mock.calls[0] as any)[1].body)).toEqual({ prompt: "por que o café tira o sono?", surface: "pesquisa" });
  });
});
