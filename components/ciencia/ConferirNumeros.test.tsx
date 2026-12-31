// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ConferirNumeros from "./ConferirNumeros";

afterEach(cleanup);
const poe = (r: RegExp, v: string) => fireEvent.change(screen.getByLabelText(r), { target: { value: v } });
describe("conferir números, na tela", () => {
  it("começa fechada e vazia; separa o que não consta, o arredondado e o que consta", () => {
    const { container } = render(<ConferirNumeros />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); poe(/^Texto a conferir/, "Foram 1.234 pacientes. A queda foi de 12,5% e 30% desistiram."); expect(screen.queryByRole("status")).toBeNull();
    poe(/^Texto da fonte/, "We enrolled 1,234 patients. Mortality fell by 12.47%.");
    expect(screen.getByRole("status").textContent).toBe("3 números no texto: 1 consta na fonte, 1 arredondado, 1 não consta.");
    expect(container.querySelector("[data-nao-constam] li")!.textContent).toBe("30%: “A queda foi de 12,5% e 30% desistiram.”"); expect(container.querySelector("[data-arredondados] li")!.textContent).toBe("12,5% (na fonte: 12.47%): “A queda foi de 12,5% e 30% desistiram.”");
    const sim = container.querySelector("[data-constam]") as HTMLDetailsElement; expect(sim.open).toBe(false); expect(sim.querySelector("p")!.textContent).toBe("1.234");
    poe(/^Texto da fonte/, "Sem número algum aqui."); expect(screen.getByRole("alert").textContent).toMatch(/^A fonte colada não tem nenhum número/);
    poe(/^Texto a conferir/, "Sem números."); expect(screen.getByRole("status").textContent).toBe("Não achei números para conferir no texto.");
  });
});
