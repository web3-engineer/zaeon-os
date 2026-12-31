// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ArvoreDePesquisa from "./ArvoreDePesquisa";

afterEach(cleanup);
const P = /^Perguntas, uma por linha/;
describe("árvore de pesquisa, na tela", () => {
  it("começa fechada e vazia; a árvore vira rodadas, e os limites mudam o que fica", () => {
    const { container } = render(<ArvoreDePesquisa />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText(P), { target: { value: "raiz\n  a\n    a1\n  b\n  c\n  d" } });
    expect(screen.getByRole("status").textContent).toBe("5 de 6 perguntas ficam, em 3 rodadas."); expect([...container.querySelectorAll("[data-cortados] li")].map((l) => l.textContent)).toEqual(["1.4 d (passa da largura)"]);
    expect([...container.querySelectorAll("[data-rodadas] > li")].map((l) => l.textContent)).toEqual(["nível 01 raiz", "nível 11.1 a1.2 b1.3 c", "nível 21.1.1 a1"]);
    fireEvent.change(screen.getByLabelText("Profundidade (níveis abaixo da pergunta)"), { target: { value: "1" } }); fireEvent.change(screen.getByLabelText("Largura (subperguntas por pergunta)"), { target: { value: "4" } }); fireEvent.change(screen.getByLabelText("Quantas por vez"), { target: { value: "2" } });
    expect(screen.getByRole("status").textContent).toBe("5 de 6 perguntas ficam, em 3 rodadas."); expect([...container.querySelectorAll("[data-cortados] li")].map((l) => l.textContent)).toEqual(["1.1.1 a1 (passa da profundidade)"]);
  });
  it("uma pergunta só recebe a dica de recuar as subperguntas", () => {
    const { container } = render(<ArvoreDePesquisa />); fireEvent.change(screen.getByLabelText(P), { target: { value: "só a pergunta" } });
    expect(screen.getByRole("status").textContent).toBe("1 de 1 pergunta fica, em 1 rodada."); expect(container.querySelector("[data-avisos]")!.textContent).toContain("Recue as subperguntas");
  });
});
