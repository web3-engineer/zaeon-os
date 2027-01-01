// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ConferirLatex from "./ConferirLatex";

afterEach(cleanup);
describe("conferência de LaTeX, na tela", () => {
  it("começa fechada e sem resultado; texto certo diz que nada quebra", () => {
    const { container } = render(<ConferirLatex />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText("Texto em LaTeX"), { target: { value: "\\section{A}\\label{sec:a}\nVeja~\\ref{sec:a} e $x$." } });
    expect(screen.getByRole("status").textContent).toBe("Não achei nada que quebre a compilação."); expect(container.querySelector("[data-achados]")).toBeNull();
    expect(container.textContent).toMatch(/Lidos: 0 ambientes, 1 rótulo, 1 referência, 0 citações\./); expect(container.textContent).toMatch(/não compila/);
  });
  it("mostra cada achado com o lugar e a linha, separando o que quebra do que é aviso", () => {
    const { container } = render(<ConferirLatex />);
    fireEvent.change(screen.getByLabelText("Texto em LaTeX"), { target: { value: "\\begin{itemize}\n\\item \\cite{a} e \\cite{falta}" } });
    fireEvent.change(screen.getByLabelText("Bibliografia em BibTeX (opcional)"), { target: { value: "@article{a, author={X}, title={T}, year=2020}" } });
    expect(screen.getByRole("status").textContent).toBe("2 problemas que quebram a compilação e 1 aviso.");
    const itens = [...container.querySelectorAll("[data-achados] li")].map((l) => l.textContent);
    expect(itens).toEqual(["texto, linha 1Quebra: \\begin{itemize} não tem \\end{itemize}.", 'texto, linha 2Quebra: A citação "falta" não tem entrada na bibliografia; no PDF sairia "[?]".', 'bibliografia, linha 1Aviso: "a" (@article) está sem periódico.']);
    expect(container.textContent).toMatch(/1 entrada na bibliografia/);
  });
});
