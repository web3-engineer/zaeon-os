// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import SelecaoDeRepositorios from "./SelecaoDeRepositorios";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const recente = new Date(Date.now() - 10 * 86_400_000).toISOString();
const LISTA = JSON.stringify([{ fullName: "lab/protein-folding", description: "Protein folding baseline", stargazersCount: 9999, pushedAt: recente, license: { key: "mit" }, homepage: "https://x.org", url: "https://github.com/lab/protein-folding" }, { fullName: "ana/notas", description: "", stargazersCount: 3, pushedAt: recente, license: null, url: "https://github.com/ana/notas" }, { fullName: "arq/velho", isArchived: true, pushedAt: recente }]);
describe("seleção de repositórios, na tela", () => {
  it("começa fechada; o assunto vira o comando; a saída colada vira a lista ordenada, com o que sai", () => {
    let nome = ""; URL.createObjectURL = (() => "blob:x") as never; URL.revokeObjectURL = (() => {}) as never; vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { nome = this.download; });
    const { container } = render(<SelecaoDeRepositorios />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(container.querySelector("[data-comando]")).toBeNull();
    fireEvent.change(screen.getByLabelText("Assunto, em poucas palavras"), { target: { value: "protein folding" } }); expect(container.querySelector("[data-comando]")!.textContent).toMatch(/^gh search repos "protein folding" --limit 50 --json fullName,/);
    fireEvent.change(screen.getByLabelText("Saída da busca"), { target: { value: LISTA } });
    expect(screen.getByRole("status").textContent).toBe("Li 3 resultados: 2 ficam, 1 sai.");
    const itens = [...container.querySelectorAll("[data-repo]")]; expect(itens.map((i) => i.getAttribute("data-repo"))).toEqual(["lab/protein-folding", "ana/notas"]);
    expect(itens[0].textContent).toContain("lab/protein-folding, 100 de 100. Manutenção 30 de 30 (último envio há 10 dias), uso 25 de 25 (9999 estrelas), completude 20 de 20, relevância 25 de 25."); expect(itens[0].querySelector("a")!.getAttribute("rel")).toBe("noopener noreferrer"); expect(itens[1].textContent).toContain("Não declara licença");
    expect(container.querySelector("[data-saem]")!.textContent).toContain("arq/velho: Está arquivado");
    fireEvent.click(screen.getByLabelText("Só o que declara licença")); expect(screen.getByRole("status").textContent).toBe("Li 3 resultados: 1 fica, 2 saem.");
    fireEvent.click(screen.getByRole("button", { name: "Baixar em Markdown" })); expect(nome).toMatch(/selecao-de-repositorios.*\.md$/);
  });
  it("texto que não é a saída da busca avisa em palavras", () => {
    render(<SelecaoDeRepositorios />); fireEvent.change(screen.getByLabelText("Saída da busca"), { target: { value: "qualquer coisa" } }); expect(screen.getByRole("alert").textContent).toMatch(/Não reconheci nenhum repositório/);
  });
});
