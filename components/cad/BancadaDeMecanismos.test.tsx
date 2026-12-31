// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BracoEmUrdf, LeituraDeTeste, bracoDeDuasJuntas } from "./BancadaDeMecanismos";
import { conferirRobo, roboEmMjcf, roboEmUrdf } from "@/lib/cad/robo";

describe("bancada de mecanismos", () => {
  it("o braço é uma descrição válida e sai em URDF com os comprimentos em metros", () => {
    const r = bracoDeDuasJuntas(300, 250);
    expect(conferirRobo(r)).toEqual([]);
    const u = roboEmUrdf(r); expect(u).toContain('<box size="0.3 0.03 0.03"/>'); expect(u).toContain('<origin xyz="0.3 0 0" rpy="0 0 0"/>');
  });
  it("o mesmo braço sai em MJCF: peças aninhadas, caixa pela metade, junta com limite e um motor por junta que se move", () => {
    const r = bracoDeDuasJuntas(300, 250), m = roboEmMjcf(r) as string, doc = new DOMParser().parseFromString(m, "application/xml");
    expect(doc.querySelector("parsererror")).toBeNull(); expect(doc.documentElement.tagName).toBe("mujoco");
    expect(doc.querySelector("compiler")?.getAttribute("angle")).toBe("radian");
    expect(m).toContain('type="box" size="0.15 0.015 0.015"');
    const moveis = r.juntas.filter((j) => j.tipo !== "fixa");
    expect(doc.querySelectorAll("joint").length).toBe(moveis.length); expect(doc.querySelectorAll("actuator > position").length).toBe(moveis.length);
    for (const j of moveis) { const el = doc.querySelector(`joint[name="${j.nome}"]`); expect(el?.getAttribute("type")).toBe("hinge"); expect(el?.parentElement?.getAttribute("name")).toBe(j.filho); expect(el?.parentElement?.parentElement?.getAttribute("name")).toBe(j.pai); expect(el?.getAttribute("range")).toBe(`${j.limite?.min} ${j.limite?.max}`); }
    expect(doc.querySelectorAll("worldbody > body").length).toBe(1);
  });
  it("MJCF: descrição inválida não sai; junta fixa não vira junta; peça móvel sem massa ganha inércia mínima; nome com aspas é escapado", () => {
    expect(roboEmMjcf({ nome: "x", pecas: [{ nome: "a" }, { nome: "b" }], juntas: [] })).toBeNull();
    expect(roboEmMjcf({ nome: "x", pecas: [], juntas: [] })).toBeNull();
    const m = roboEmMjcf({ nome: 'r"1', pecas: [{ nome: "base", caixa: [0.1, 0.1, 0.1], massa: 1 }, { nome: "placa" }, { nome: "carro" }], juntas: [
      { nome: "solda", tipo: "fixa", pai: "base", filho: "placa", origem: [0, 0, 0.05] },
      { nome: "trilho", tipo: "prismatica", pai: "placa", filho: "carro", eixo: [1, 0, 0], limite: { min: 0, max: 0.2 } }] }) as string;
    const doc = new DOMParser().parseFromString(m, "application/xml");
    expect(doc.querySelector("parsererror")).toBeNull(); expect(doc.documentElement.getAttribute("model")).toBe('r"1');
    expect(doc.querySelectorAll("joint").length).toBe(1); expect(doc.querySelector("joint")?.getAttribute("type")).toBe("slide");
    expect(doc.querySelector('body[name="placa"]')?.getAttribute("pos")).toBe("0 0 0.05"); expect(doc.querySelector('body[name="placa"] > inertial')).toBeNull();
    expect(doc.querySelector('body[name="carro"] > inertial')?.getAttribute("mass")).toBe("0.001");
    expect(doc.querySelector("position")?.getAttribute("ctrlrange")).toBe("0 0.2");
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
    expect((screen.getByRole("button", { name: /MuJoCo/ }) as HTMLButtonElement).disabled).toBe(true);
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
