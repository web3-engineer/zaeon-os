// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { SugestoesDeArquivo } from "./SugestoesDeArquivo";

afterEach(cleanup);
const bib = [{ id: "1", title: "Entropia e informação" }, { id: "2", title: "Artigo sobre redes neurais" }];

describe("SugestoesDeArquivo", () => {
  it("sem @ aberto não aparece; com @ mostra o que combina e, ao escolher, entrega o arquivo e o texto sem a menção", () => {
    const aoEscolher = vi.fn();
    const r = render(<SugestoesDeArquivo texto="resuma isto" arquivos={bib} aoEscolher={aoEscolher} />);
    expect(r.container.firstChild).toBeNull();
    r.rerender(<SugestoesDeArquivo texto="resuma @entr" arquivos={bib} aoEscolher={aoEscolher} />);
    const botoes = r.container.querySelectorAll("[data-arquivo]"); expect(botoes).toHaveLength(1); expect(botoes[0].textContent).toBe("Entropia e informação");
    fireEvent.click(botoes[0]); expect(aoEscolher).toHaveBeenCalledWith(bib[0], "resuma ");
  });
  it("nada combina: some; biblioteca vazia: explica como passar a ter o que citar", () => {
    const r = render(<SugestoesDeArquivo texto="@zzz" arquivos={bib} aoEscolher={() => {}} />);
    expect(r.container.firstChild).toBeNull();
    r.rerender(<SugestoesDeArquivo texto="@" arquivos={[]} aoEscolher={() => {}} />);
    expect(r.container.querySelector("[data-sem-arquivos]")!.textContent).toContain("Sua biblioteca está vazia");
  });
});
