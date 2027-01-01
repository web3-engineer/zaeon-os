// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Fabricabilidade from "./Fabricabilidade";

afterEach(cleanup);
describe("a peça dá para fabricar?, na tela", () => {
  it("começa fechada e pedindo medida; confere a impressão, aceita vírgula, troca de processo e guarda o que foi digitado em cada um", () => {
    const { container } = render(<Fabricabilidade />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.getByRole("status").textContent).toBe("Preencha ao menos uma medida para conferir."); expect(container.querySelector("[data-regras]")).toBeNull();
    fireEvent.change(screen.getByLabelText("Diâmetro do bico (mm)"), { target: { value: "0,4" } }); fireEvent.change(screen.getByLabelText("Parede mais fina (mm)"), { target: { value: "0,3" } }); fireEvent.change(screen.getByLabelText("Maior vão sem apoio (ponte) (mm)"), { target: { value: "10" } });
    expect(screen.getByRole("status").textContent).toBe("2 regras conferidas: 1 impede a fabricação.");
    expect([...container.querySelectorAll("[data-regras] li")].map((l) => `${l.getAttribute("data-estado")}|${l.textContent}`)).toEqual(["falha|Impede. Parede de 0,3 mm está abaixo do mínimo de 0,4 mm.Conserto: Engrosse para 0,8 mm (duas passadas do bico) ou mais.", "ok|Passa. Ponte de 10 mm: sai limpa."]);
    fireEvent.change(screen.getByLabelText("Processo"), { target: { value: "dobra" } });
    expect(screen.queryByLabelText("Diâmetro do bico (mm)")).toBeNull(); expect(screen.getByRole("status").textContent).toBe("Preencha ao menos uma medida para conferir.");
    fireEvent.change(screen.getByLabelText("Espessura da chapa (mm)"), { target: { value: "2" } }); fireEvent.change(screen.getByLabelText("Raio interno da dobra (mm)"), { target: { value: "1.5" } });
    expect(container.querySelector("[data-regras] li")!.textContent).toMatch(/^Atenção\. Raio interno da dobra de 1,5 mm passa do mínimo \(1 mm\)/);
    fireEvent.change(screen.getByLabelText("Processo"), { target: { value: "impressao" } });
    expect((screen.getByLabelText("Parede mais fina (mm)") as HTMLInputElement).value).toBe("0,3"); expect(container.querySelectorAll("[data-regras] li")).toHaveLength(2);
  });
});
