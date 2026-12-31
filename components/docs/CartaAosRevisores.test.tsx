// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import CartaAosRevisores from "./CartaAosRevisores";
import { cartaEmMarkdown, lerParecer, VAGA_RESPOSTA } from "@/lib/docs/cartaAosRevisores";

afterEach(cleanup);
const P = "Reviewer 1\nMajor comments\n1. The control group is missing.\nMinor comments\n- Typo in the abstract.\n\nRevisor 2\nO método não descreve a calibração.";
const poe = (r: RegExp, v: string) => fireEvent.change(screen.getByLabelText(r), { target: { value: v } });
describe("carta aos revisores, na tela", () => {
  it("começa fechada e vazia; conta e lista os pontos; confere a carta em andamento", () => {
    const { container } = render(<CartaAosRevisores />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    poe(/^Parecer dos revisores/, P);
    expect(screen.getByRole("status").textContent).toBe("3 pontos de 2 revisores: 2 maiores e 1 menor.");
    expect([...container.querySelectorAll("[data-pontos] li")].map((l) => l.textContent)).toEqual(["1.1 (Revisor 1, maior): The control group is missing.", "1.2 (Revisor 1, menor): Typo in the abstract.", "2.1 (Revisor 2, maior): O método não descreve a calibração."]);
    expect((container.querySelector("[data-conferir-carta]") as HTMLDetailsElement).open).toBe(false);
    const c = cartaEmMarkdown(lerParecer(P)); poe(/^Carta, no formato/, c);
    expect(container.querySelector("[data-falta]")!.textContent).toBe("Em branco em 3 de 3: 1.1 (resposta e mudança), 1.2 (resposta e mudança), 2.1 (resposta e mudança).");
    poe(/^Carta, no formato/, c.replace(`**Resposta:** ${VAGA_RESPOSTA}`, "**Resposta:** Incluímos o grupo."));
    expect(container.querySelector("[data-falta]")!.textContent).toBe("Em branco em 3 de 3: 1.1 (mudança), 1.2 (resposta e mudança), 2.1 (resposta e mudança).");
    poe(/^Parecer dos revisores/, "ok"); expect(screen.getAllByRole("status")[0].textContent).toBe("Não achei nenhum comentário no texto.");
  });
});
