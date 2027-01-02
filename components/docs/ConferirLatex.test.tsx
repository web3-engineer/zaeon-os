// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ConferirLatex from "./ConferirLatex";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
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
  it("Gerar o PDF: manda o texto e a bibliografia, e mostra o arquivo para baixar e ver (fechado)", async () => {
    const pedidos: unknown[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init: RequestInit) => { pedidos.push(JSON.parse(String(init.body))); return new Response(new Blob(["%PDF-1.5 falso"], { type: "application/pdf" }), { status: 200, headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="documento.pdf"' } }); }));
    URL.createObjectURL = vi.fn(() => "blob:pdf-de-teste"); URL.revokeObjectURL = vi.fn();
    const { container } = render(<ConferirLatex />);
    const gerar = screen.getByRole("button", { name: "Gerar o PDF" }) as HTMLButtonElement;
    expect(gerar.disabled).toBe(true);       // sem texto não há o que compilar
    fireEvent.change(screen.getByLabelText("Texto em LaTeX"), { target: { value: "\\documentclass{article}\\begin{document}Oi\\end{document}" } });
    fireEvent.change(screen.getByLabelText("Bibliografia em BibTeX (opcional)"), { target: { value: "@book{a,title={T}}" } });
    fireEvent.click(gerar);
    await waitFor(() => expect(screen.getByRole("link", { name: /Baixar documento\.pdf/ })).toBeTruthy());
    expect(pedidos).toEqual([{ tex: "\\documentclass{article}\\begin{document}Oi\\end{document}", bib: "@book{a,title={T}}", nome: "" }]);
    const ver = container.querySelector("[data-ver-pdf]") as HTMLDetailsElement;
    expect(ver.open).toBe(false); expect(ver.querySelector("iframe")!.getAttribute("src")).toBe("blob:pdf-de-teste");
  });
  it("mexeu no texto depois de gerar: o PDF antigo sai da tela; resultado de rascunho que já mudou é descartado", async () => {
    let soltar: (r: Response) => void = () => {};
    const pdf = () => new Response(new Blob(["%PDF-1.5 falso"], { type: "application/pdf" }), { status: 200, headers: { "Content-Type": "application/pdf" } });
    const busca = vi.fn(async () => pdf()); vi.stubGlobal("fetch", busca);
    URL.createObjectURL = vi.fn(() => "blob:pdf-de-teste"); URL.revokeObjectURL = vi.fn();
    const { container } = render(<ConferirLatex />);
    const campo = screen.getByLabelText("Texto em LaTeX");
    fireEvent.change(campo, { target: { value: "\\documentclass{article}\\begin{document}A\\end{document}" } });
    fireEvent.click(screen.getByRole("button", { name: "Gerar o PDF" }));
    await waitFor(() => expect(container.querySelector("[data-ver-pdf]")).not.toBeNull());
    fireEvent.change(campo, { target: { value: "\\documentclass{article}\\begin{document}B\\end{document}" } });
    await waitFor(() => expect(container.querySelector("[data-ver-pdf]")).toBeNull()); expect(screen.queryByRole("link", { name: /Baixar/ })).toBeNull();
    // compilação em andamento + edição: a resposta atrasada não aparece
    busca.mockImplementationOnce(() => new Promise<Response>((ok) => { soltar = ok; }));
    fireEvent.click(screen.getByRole("button", { name: "Gerar o PDF" }));
    fireEvent.change(campo, { target: { value: "\\documentclass{article}\\begin{document}C\\end{document}" } });
    soltar(pdf()); await new Promise((r) => setTimeout(r, 20));
    expect(container.querySelector("[data-ver-pdf]")).toBeNull(); expect((screen.getByRole("button", { name: "Gerar o PDF" }) as HTMLButtonElement).disabled).toBe(false);
  });
  it("a conexão cai no meio do PDF: mostra o recado e o botão volta", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, headers: new Headers({ "Content-Type": "application/pdf" }), blob: async () => { throw new TypeError("caiu"); } })));
    render(<ConferirLatex />);
    fireEvent.change(screen.getByLabelText("Texto em LaTeX"), { target: { value: "\\documentclass{article}\\begin{document}A\\end{document}" } });
    fireEvent.click(screen.getByRole("button", { name: "Gerar o PDF" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("A conexão caiu"));
    expect((screen.getByRole("button", { name: "Gerar o PDF" }) as HTMLButtonElement).disabled).toBe(false);
  });
  it("não compilou: mostra o recado e cada motivo com a linha, sem link de PDF", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ erro: "O documento não compilou.", motivos: ["linha 3: Undefined control sequence (em: \\comandoquenaoexiste)"] }), { status: 422, headers: { "Content-Type": "application/json" } })));
    const { container } = render(<ConferirLatex />);
    fireEvent.change(screen.getByLabelText("Texto em LaTeX"), { target: { value: "\\documentclass{article}\\begin{document}\\comandoquenaoexiste\\end{document}" } });
    fireEvent.click(screen.getByRole("button", { name: "Gerar o PDF" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("O documento não compilou."));
    expect([...container.querySelectorAll("[data-motivos] li")].map((l) => l.textContent)).toEqual(["linha 3: Undefined control sequence (em: \\comandoquenaoexiste)"]);
    expect(container.querySelector("[data-ver-pdf]")).toBeNull();
  });
});
