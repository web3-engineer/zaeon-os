// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DaParaCortar, DaParaImprimir } from "./ConferirFabricacao";
import { chapaComFuros } from "@/lib/cad/perfil2d";

afterEach(cleanup);
describe("conferência de fabricação, na bancada", () => {
  it("corte: começa fechado; chapa boa diz que nada impede e mostra as contas; trocar o processo muda o veredito", () => {
    const { container } = render(<DaParaCortar perfil={chapaComFuros({ nome: "c", largura: 120, altura: 80, espessura: 6, material: "aço", furos: [{ x: 60, y: 40, diametro: 7 }] })} />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false);
    expect(screen.getByRole("status").textContent).toBe("Nada impede o corte em laser."); expect(container.textContent).toMatch(/Perfurações2/); expect(container.textContent).toMatch(/Peso \(aço\)/);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "plasma" } });
    expect(screen.getByRole("alert").textContent).toMatch(/furo 1 tem 7 mm.*perto de 9 mm/); expect(screen.queryByRole("status")).toBeNull();
    expect(container.textContent).toMatch(/valores de referência/);
  });
  it("impressão: mostra o teto de material; mesa pequena vira problema; o preço do quilo faz aparecer o custo", () => {
    const { container } = render(<DaParaImprimir volumeMm3={10000} tamanho={[60, 40, 20]} />);
    expect(screen.getByRole("status").textContent).toBe("A peça cabe na impressora."); expect(container.textContent).toMatch(/Material, no máximo12,4 g/); expect(container.textContent).not.toMatch(/Custo do material/);
    fireEvent.change(screen.getByLabelText("Preço do quilo (opcional)"), { target: { value: "100" } });
    expect(container.textContent).toMatch(/Custo do material, no máximo1,24/);
    fireEvent.change(screen.getByLabelText("Mesa: largura (mm)"), { target: { value: "30" } }); fireEvent.change(screen.getByLabelText("Profundidade (mm)"), { target: { value: "30" } });
    expect(screen.getByRole("alert").textContent).toMatch(/não cabe na impressora de 30 × 30 × 250 mm/);
    fireEvent.change(screen.getByLabelText("Material"), { target: { value: "abs" } });
    expect(container.textContent).toMatch(/Material, no máximo10,4 g/); expect(container.textContent).toMatch(/peça maciça/);
  });
});
