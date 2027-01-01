// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import HistoricoDeAjustes from "./HistoricoDeAjustes";
import { CHAVE_AJUSTES, CHAVE_HISTORICO, gravarAjustes } from "@/lib/aparelho/historicoDeAjustes";

beforeEach(() => localStorage.clear()); afterEach(cleanup);
describe("histórico dos ajustes, na tela", () => {
  it("vazio diz que não há mudanças; começa fechado", () => {
    const { container } = render(<HistoricoDeAjustes />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(container.textContent).toContain("Ainda não há mudanças registradas neste aparelho."); expect(screen.queryByRole("button")).toBeNull();
  });
  it("lista as mudanças em frases; voltar desfaz e registra; apagar limpa só o histórico", () => {
    gravarAjustes(localStorage, { esforco: "profundo", semPerguntas: false }, new Date("2026-12-31T12:00:00Z")); gravarAjustes(localStorage, { esforco: "profundo", semPerguntas: false, regras: ["abnt"] }, new Date("2026-12-31T12:05:00Z"));
    const { container } = render(<HistoricoDeAjustes />);
    expect([...container.querySelectorAll("ol > li ul")].map((u) => u.textContent)).toEqual(["Regra ligada: Citações em ABNT.", "Esforço: de Normal para Profundo."]);
    fireEvent.click(screen.getAllByRole("button", { name: "Voltar a como estava antes" })[0]);
    expect(JSON.parse(localStorage.getItem(CHAVE_AJUSTES)!)).toEqual({ esforco: "profundo", semPerguntas: false }); expect(container.querySelectorAll("ol > li").length).toBe(3); expect(container.querySelector("ol > li ul")!.textContent).toBe("Regra desligada: Citações em ABNT."); expect(container.textContent).toMatch(/voltaram a como estavam/);
    fireEvent.click(screen.getByRole("button", { name: "Apagar o histórico" }));
    expect(localStorage.getItem(CHAVE_HISTORICO)).toBeNull(); expect(localStorage.getItem(CHAVE_AJUSTES)).not.toBeNull(); expect(container.querySelector("ol")).toBeNull();
  });
});
