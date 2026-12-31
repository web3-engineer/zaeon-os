// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import SinaisDaCorrida from "./SinaisDaCorrida";

afterEach(cleanup);
const poe = (v: string) => fireEvent.change(screen.getByLabelText(/^Registro da corrida/), { target: { value: v } });
describe("sinais da corrida, na tela", () => {
  it("começa fechada e vazia; corrida ruim mostra onde parar e os sinais; corrida boa e registro sem números têm sua frase", () => {
    const { container } = render(<SinaisDaCorrida />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    poe("step=0 loss=0.9\nstep=1 loss=0.5\nstep=2 loss=nan\nstep=3 loss=nan");
    expect(screen.getByRole("status").textContent).toBe("A corrida devia ter parado na linha 3 de 4; 1 linha veio depois."); expect(container.querySelector("[data-series]")!.textContent).toBe("Séries lidas: step (4), loss (4).");
    expect([...container.querySelectorAll("[data-sinais] > li")].map((x) => x.textContent)).toEqual(["Linha 3, barra: loss virou NaN. Daqui em diante os números não valem."]);
    poe("loss=0.9\nloss=0.5\nloss=0.3"); expect(screen.getByRole("status").textContent).toBe("Nenhum sinal de problema nas séries lidas."); expect(container.querySelector("[data-sinais]")).toBeNull();
    poe("acc=0.1\nacc=0.1\nacc=0.1\nacc=0.1\nacc=0.1"); expect(screen.getByRole("status").textContent).toBe("Nada que barre a corrida, mas há pontos de atenção.");
    poe("só texto"); expect(screen.getByRole("alert").textContent).toBe("Não achei nenhum par nome=valor no registro.");
  });
});
