// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import DadosDoAparelho from "./DadosDoAparelho";

beforeEach(() => { window.localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const arquivo = (o: unknown) => new File([typeof o === "string" ? o : JSON.stringify(o)], "dados.json", { type: "application/json" });
const escolher = (f: File) => fireEvent.change(document.querySelector("input[type=file]")!, { target: { files: [f] } });

describe("dados do aparelho, na tela", () => {
  it("começa fechado; sem nada guardado, baixar avisa em vez de gerar arquivo vazio", () => {
    const cria = vi.fn(() => "blob:x"); URL.createObjectURL = cria as never;
    const { container } = render(<DadosDoAparelho />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Baixar os dados deste aparelho" }));
    expect(screen.getByRole("status").textContent).toMatch(/Ainda não há nada/); expect(cria).not.toHaveBeenCalled();
  });
  it("baixar gera o arquivo e diz quantos foram e quantos ficaram de propósito", async () => {
    window.localStorage.setItem("zaeon.lab.skin", "aurora"); window.localStorage.setItem("zaeon:app-login", "1");
    let blob: Blob | null = null; URL.createObjectURL = ((b: Blob) => { blob = b; return "blob:x"; }) as never; URL.revokeObjectURL = (() => {}) as never;
    const clique = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<DadosDoAparelho />);
    fireEvent.click(screen.getByRole("button", { name: "Baixar os dados deste aparelho" }));
    expect(clique).toHaveBeenCalled(); expect(blob!.type).toBe("application/json");
    expect(screen.getByRole("status").textContent).toMatch(/1 item\. 1 ficou de fora de propósito/);
  });
  it("trazer: mostra o que o arquivo tem, pede a escolha e só então grava; por padrão não substitui", async () => {
    window.localStorage.setItem("zaeon.lab.skin", "noite");
    render(<DadosDoAparelho />);
    escolher(arquivo({ tipo: "zaeon-aparelho", versao: 1, feitoEm: "2026-12-30T10:00:00Z", itens: { "zaeon.lab.skin": "aurora", "zaeon:chat:ajustes": "A", "zaeon:app-login": "1", outro: "x" } }));
    await waitFor(() => expect(document.querySelector("[data-conferir-mala]")).toBeTruthy());
    expect(document.querySelector("[data-conferir-mala]")!.textContent).toMatch(/2 itens, feito em 2026-12-30\. 2 foram recusados/);
    expect(window.localStorage.getItem("zaeon:chat:ajustes")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Trazer o que falta" }));
    expect(window.localStorage.getItem("zaeon:chat:ajustes")).toBe("A"); expect(window.localStorage.getItem("zaeon.lab.skin")).toBe("noite"); expect(window.localStorage.getItem("zaeon:app-login")).toBeNull(); expect(window.localStorage.getItem("outro")).toBeNull();
    expect(screen.getByRole("status").textContent).toMatch(/1 item entrou, 1 já existia e ficou como estava/);
  });
  it("com substituir marcado troca o que existe; arquivo que não é da Zaeon dá erro e não grava nada", async () => {
    window.localStorage.setItem("zaeon.lab.skin", "noite");
    render(<DadosDoAparelho />);
    escolher(arquivo("isto não é json"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/não é um arquivo de dados da Zaeon/));
    expect(document.querySelector("[data-conferir-mala]")).toBeNull();
    escolher(arquivo({ tipo: "zaeon-aparelho", versao: 1, itens: { "zaeon.lab.skin": "aurora" } }));
    await waitFor(() => expect(document.querySelector("[data-conferir-mala]")).toBeTruthy());
    fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Trazer e substituir" }));
    expect(window.localStorage.getItem("zaeon.lab.skin")).toBe("aurora");
  });
});
