// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PlanoDeProjeto from "./PlanoDeProjeto";

afterEach(cleanup);
const por = (rotulo: string, v: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: v } });
describe("plano de projeto, na tela", () => {
  it("começa fechado e vazio; pede a data; mostra os cinco marcos com data e papel; avisa quando o tempo é curto", () => {
    const { container } = render(<PlanoDeProjeto />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull(); expect(screen.queryByRole("alert")).toBeNull();
    por("Nome do projeto", "Estação de clima"); expect(screen.getByRole("alert").textContent).toBe("Escolha a data de início.");
    por("Começa em", "2027-02-01"); por("Tipo de projeto", "hardware"); por("Semanas até a entrega", "10"); por("Horas por semana", "6");
    expect(screen.getByRole("status").textContent).toBe("Cinco marcos em 10 semanas, 60 horas ao todo, com entrega em 11/04/2027.");
    const marcos = [...container.querySelectorAll("[data-marcos] > li")]; expect(marcos).toHaveLength(5); expect(marcos[2].querySelector("p")!.textContent).toBe("3. Primeira versão 22/02/2027 a 14/03/2027, 3 semanas, 18 h"); expect(marcos[2].textContent).toContain("Seu papel: Fazer o caminho principal funcionar antes de qualquer acabamento.");
    por("Seu papel", "apresentacao"); expect(container.querySelectorAll("[data-marcos] > li")[4].textContent).toContain("Seu papel: Apresentar e guardar o material para quem não viu.");
    expect(container.querySelector("[data-avisos]")).toBeNull(); por("Semanas até a entrega", "5"); por("Horas por semana", "2,5"); expect(container.querySelectorAll("[data-avisos] li")).toHaveLength(2);
    por("Semanas até a entrega", "3"); expect(screen.getByRole("alert").textContent).toBe("O plano tem cinco marcos: use de 5 a 52 semanas.");
  });
});
