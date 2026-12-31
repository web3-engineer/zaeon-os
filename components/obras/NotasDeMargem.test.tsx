// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import NotasDeMargem from "./NotasDeMargem";

const C = { folha: "#fff", tinta: "#111", suave: "#555", linha: "#ccc" };
beforeEach(() => window.localStorage.clear());
afterEach(cleanup);
describe("notas de margem, na tela", () => {
  it("começa fechada; guarda a nota na página atual, lembra no aparelho, leva à página e apaga", () => {
    const irPara = vi.fn();
    const { container, unmount } = render(<NotasDeMargem obraId="o1" titulo="Fisiologia" pagina={12} irPara={irPara} c={C} />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.getByRole("status").textContent).toBe("Nenhuma nota ainda.");
    expect((screen.getByRole("button", { name: "Guardar a nota" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Nota para a página 12"), { target: { value: "A pressão comanda a filtração." } }); fireEvent.click(screen.getByRole("button", { name: "Guardar a nota" }));
    expect(screen.getByRole("status").textContent).toBe("1 nota em 1 página."); expect((screen.getByLabelText("Nota para a página 12") as HTMLTextAreaElement).value).toBe(""); expect(container.querySelector("summary")!.textContent).toBe("Minhas notas (1)");
    fireEvent.click(screen.getByRole("button", { name: "página 12" })); expect(irPara).toHaveBeenCalledWith(12);
    unmount();
    const de = render(<NotasDeMargem obraId="o1" titulo="Fisiologia" pagina={3} c={C} />); expect(de.container.querySelector("[data-notas] li p")!.textContent).toBe("A pressão comanda a filtração.");
    de.unmount(); const outra = render(<NotasDeMargem obraId="o2" titulo="Outra" c={C} />); expect(outra.container.querySelector("[data-notas]")).toBeNull(); expect(screen.getByLabelText("Nova nota")).toBeTruthy(); outra.unmount();
    render(<NotasDeMargem obraId="o1" titulo="Fisiologia" pagina={3} c={C} />); fireEvent.click(screen.getByRole("button", { name: "Apagar a nota da página 12" }));
    expect(screen.getByRole("status").textContent).toBe("Nenhuma nota ainda."); expect(window.localStorage.getItem("zaeon:leitura:notas:o1")).toBeNull();
  });
});
