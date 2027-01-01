// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FilaDeEnvio } from "./FilaDeEnvio";

afterEach(cleanup);
const base = { aoPor: () => {}, aoTirar: () => {}, aoEnviarAgora: () => {} };
describe("fila de envio, na tela", () => {
  it("sem fila, sem aviso e sem resposta saindo, não ocupa a tela", () => {
    const { container } = render(<FilaDeEnvio {...base} fila={[]} ocupado={false} rascunho="texto" />);
    expect(container.innerHTML).toBe("");
  });
  it("durante a resposta, com texto na caixa, convida a pôr na fila; sem texto, não", () => {
    const aoPor = vi.fn();
    const { container, rerender } = render(<FilaDeEnvio {...base} aoPor={aoPor} fila={[]} ocupado rascunho="  " />);
    expect(container.innerHTML).toBe("");
    rerender(<FilaDeEnvio {...base} aoPor={aoPor} fila={[]} ocupado rascunho="e depois?" />);
    fireEvent.click(screen.getByRole("button", { name: "Enviar quando esta resposta terminar" })); expect(aoPor).toHaveBeenCalledTimes(1);
  });
  it("mostra a fila na ordem, deixa tirar, e com a fila cheia o convite some", () => {
    const aoTirar = vi.fn(), fila = [{ id: "a", texto: "um" }, { id: "b", texto: "dois" }, { id: "c", texto: "três" }];
    const { container } = render(<FilaDeEnvio {...base} aoTirar={aoTirar} fila={fila} ocupado rascunho="quarta" aviso="A fila já tem 3 mensagens." />);
    expect([...container.querySelectorAll("[data-item] span")].map((e) => e.textContent)).toEqual(["1. um", "2. dois", "3. três"]);
    expect(container.querySelector("[data-titulo]")!.textContent).toMatch(/^3 mensagens saem/); expect(container.querySelector("[data-por-na-fila]")).toBeNull();
    expect(container.querySelector("[data-enviar-agora]")).toBeNull(); expect(screen.getByRole("alert").textContent).toBe("A fila já tem 3 mensagens.");
    fireEvent.click(screen.getByRole("button", { name: "Tirar da fila a mensagem 2" })); expect(aoTirar).toHaveBeenCalledWith("b");
  });
  it("com o chat parado e a fila presa, diz por quê e oferece mandar a primeira", () => {
    const aoEnviarAgora = vi.fn();
    const { container } = render(<FilaDeEnvio {...base} aoEnviarAgora={aoEnviarAgora} fila={[{ id: "a", texto: "um" }]} ocupado={false} rascunho="voltou" />);
    expect(container.querySelector("[data-titulo]")!.textContent).toMatch(/fila está parada/);
    fireEvent.click(screen.getByRole("button", { name: "Enviar a primeira agora" })); expect(aoEnviarAgora).toHaveBeenCalledTimes(1);
  });
});
