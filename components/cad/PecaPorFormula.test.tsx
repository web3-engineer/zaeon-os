// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PecaPorFormula from "./PecaPorFormula";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const medidas = () => document.querySelector("[data-medidas]")!.textContent!;
describe("peça por fórmula, na bancada", () => {
  it("mostra um controle por parâmetro e as medidas; mexer no controle muda a peça", () => {
    render(<PecaPorFormula />);
    expect(screen.getAllByRole("slider").length).toBe(6);
    expect(medidas()).toMatch(/60 × 40 × 20 mm/);
    fireEvent.change(screen.getByRole("slider", { name: "Largura" }), { target: { value: "100" } });
    expect(medidas()).toMatch(/100 × 40 × 20 mm/);
    expect((screen.getByRole("button", { name: "Baixar para impressão 3D (STL)" }) as HTMLButtonElement).disabled).toBe(false);
  });
  it("trocar de forma troca os controles e guarda o que foi mexido em cada uma; medida ruim é avisada", () => {
    render(<PecaPorFormula />);
    fireEvent.change(screen.getByRole("slider", { name: "Largura" }), { target: { value: "100" } });
    fireEvent.change(screen.getByRole("combobox", { name: /^Forma/ }), { target: { value: "anel" } });
    expect(screen.getAllByRole("slider").length).toBe(3); expect(medidas()).toMatch(/62 × 62 × 12 mm/);
    fireEvent.change(screen.getByRole("slider", { name: "Raio do anel" }), { target: { value: "8" } }); fireEvent.change(screen.getByRole("slider", { name: "Raio do tubo" }), { target: { value: "10" } });
    expect(screen.getByRole("alert").textContent).toMatch(/furo do meio some/);
    fireEvent.change(screen.getByRole("combobox", { name: /^Forma/ }), { target: { value: "bloco" } });
    expect(medidas()).toMatch(/100 × 40 × 20 mm/);
  });
  it("baixar entrega um STL binário com o nome da forma", () => {
    let blob: Blob | null = null; URL.createObjectURL = ((b: Blob) => { blob = b; return "blob:x"; }) as never; URL.revokeObjectURL = (() => {}) as never;
    let nome = ""; vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { nome = this.download; });
    render(<PecaPorFormula />);
    fireEvent.click(screen.getByRole("button", { name: "Baixar para impressão 3D (STL)" }));
    expect(nome).toMatch(/peca-bloco.*\.stl$/); expect(blob!.type).toBe("model/stl"); expect(blob!.size).toBeGreaterThan(84 + 50 * 200); expect((blob!.size - 84) % 50).toBe(0);
  });
});
