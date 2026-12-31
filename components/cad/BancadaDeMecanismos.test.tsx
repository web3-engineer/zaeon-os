// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BracoEmUrdf, LeituraDeTeste, bracoDeDuasJuntas } from "./BancadaDeMecanismos";
import { conferirRobo, roboEmUrdf } from "@/lib/cad/robo";

describe("bancada de mecanismos", () => {
  it("o braço é uma descrição válida e sai em URDF com os comprimentos em metros", () => {
    const r = bracoDeDuasJuntas(300, 250);
    expect(conferirRobo(r)).toEqual([]);
    const u = roboEmUrdf(r); expect(u).toContain('<box size="0.3 0.03 0.03"/>'); expect(u).toContain('<origin xyz="0.3 0 0" rpy="0 0 0"/>');
  });
  it("esticado para a frente a ponta fica na soma; comprimento inválido avisa e trava o botão", () => {
    render(<BracoEmUrdf />);
    fireEvent.change(screen.getByLabelText(/Ombro/), { target: { value: "0" } }); fireEvent.change(screen.getByLabelText(/Cotovelo/), { target: { value: "0" } });
    expect(screen.getByText(/Ponta a 550 mm para a frente e 0 mm para o lado/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Ombro/), { target: { value: "1.57" } });
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain("ombro em 90 graus");
    fireEvent.change(screen.getByLabelText("Braço (mm)"), { target: { value: "0" } });
    expect(screen.getByRole("alert").textContent).toContain("entre 1 e 2000 mm");
    expect((screen.getByRole("button", { name: /URDF/ }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("lê a saída do teste e diz a cor da rodada; saída estranha não vira número", () => {
    render(<LeituraDeTeste />);
    const caixa = screen.getByLabelText(/Cole a saída/);
    expect(screen.getByText("Nada colado ainda.")).toBeTruthy();
    fireEvent.change(caixa, { target: { value: " Test Files  1 failed | 3 passed (4)\n      Tests  1 failed | 11 passed (12)" } });
    expect(screen.getByText("11 passaram, 1 falhou. Rodada vermelha.")).toBeTruthy();
    fireEvent.change(caixa, { target: { value: "===== 7 passed in 0.31s =====" } });
    expect(screen.getByText("7 passaram, 0 falharam. Rodada verde.")).toBeTruthy();
    fireEvent.change(caixa, { target: { value: "olá mundo" } });
    expect(screen.getByText(/Não reconheci essa saída/)).toBeTruthy();
  });
});
