// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import HorarioDeEstudo, { chaveDoHorario } from "./HorarioDeEstudo";

const agora = new Date(2026, 11, 31, 10, 0, 0);
beforeEach(() => { cleanup(); window.localStorage.clear(); });

describe("horário de estudo", () => {
  it("lê a frase, mostra a próxima vez, libera o botão e guarda no aparelho", () => {
    render(<HorarioDeEstudo titulo="Física 1" agora={agora} />);
    const bt = screen.getByRole("button", { name: "Pôr no meu calendário" }) as HTMLButtonElement;
    expect(bt.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Quando você quer estudar/), { target: { value: "seg a sex 18h" } });
    expect(screen.getByText(/Entendi: de segunda a sexta, às 18h\. A próxima vez é quinta-feira, 31 de dezembro/)).toBeTruthy();
    expect(bt.disabled).toBe(false);
    expect(window.localStorage.getItem(chaveDoHorario("Física 1"))).toBe("seg a sex 18h");
    expect(chaveDoHorario("Física 1")).toBe("zaeon.estudo.horario.v1:fisica-1");
  });
  it("frase sem sentido e intervalo não liberam o botão; apagar limpa o guardado", () => {
    render(<HorarioDeEstudo titulo="Física 1" agora={agora} />);
    const campo = screen.getByLabelText(/Quando você quer estudar/), bt = screen.getByRole("button", { name: "Pôr no meu calendário" }) as HTMLButtonElement;
    fireEvent.change(campo, { target: { value: "quando der" } });
    expect(screen.getByText(/Não entendi esse horário/)).toBeTruthy(); expect(bt.disabled).toBe(true);
    fireEvent.change(campo, { target: { value: "a cada 2 horas" } });
    expect(screen.getByText(/não cabe num calendário/)).toBeTruthy(); expect(bt.disabled).toBe(true);
    fireEvent.change(campo, { target: { value: "" } });
    expect(window.localStorage.getItem(chaveDoHorario("Física 1"))).toBeNull();
  });
  it("volta com a frase guardada", () => {
    window.localStorage.setItem(chaveDoHorario("Física 1"), "todo dia 7h30");
    render(<HorarioDeEstudo titulo="Física 1" agora={agora} />);
    expect(screen.getByText("Horário de estudo: todo dia, às 7h30")).toBeTruthy();
  });
});
