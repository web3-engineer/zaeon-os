// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import NotaDasFontes from "./NotaDasFontes";

afterEach(cleanup);
const poe = (r: RegExp, v: string) => fireEvent.change(screen.getByLabelText(r), { target: { value: v } });
describe("nota das fontes, na tela", () => {
  it("começa fechada e vazia; lista sozinha já dá nota; com o texto, ordena da pior para a melhor e avisa", () => {
    const { container } = render(<NotaDasFontes />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    poe(/^Lista de referências/, "[1] SILVA, A. Sono. Revista X, v. 2, n. 1, 2021. DOI 10.1234/x.1\n[2] Sono. Wikipédia. https://pt.wikipedia.org/wiki/Sono");
    expect(screen.getByRole("status").textContent).toBe("2 fontes, nota média 4 de 10."); expect(screen.queryByRole("alert")).toBeNull();
    poe(/^Texto que cita/, "A [2]. B [2]. C [2]. D [1]. E [7].");
    expect(screen.getByRole("status").textContent).toBe("2 fontes, nota média 5,5 de 10; 1 fonte fraca sustenta muito do texto; 1 chamada aponta para número que não está na lista.");
    expect(screen.getByRole("alert").textContent).toBe("Olhe primeiro: [2] é fonte fraca citada três vezes ou mais."); expect(container.querySelector("[data-sem-fonte]")!.textContent).toBe("Chamadas sem fonte na lista: [7].");
    const linhas = [...container.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].slice(0, 5).map((td) => td.textContent).join("|"));
    expect(linhas).toEqual(["2|3|enciclopédia aberta|3×|nenhum", "1|8|artigo de periódico|1×|tem DOI, tem ano"]); expect(container.querySelector("tr[data-fonte='1'] td:nth-child(2)")!.getAttribute("title")).toBe("tipo 5 + autoridade 2 + uso no texto 1");
  });
});
