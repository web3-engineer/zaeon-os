// @vitest-environment jsdom
import { webcrypto } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ProvenienciaDeDados from "./ProvenienciaDeDados";

beforeAll(() => { if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true }); });
afterEach(cleanup);
const arq = (nome: string, texto: string) => { const f = new File([texto], nome), b = new TextEncoder().encode(texto); Object.defineProperty(f, "arrayBuffer", { value: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }); return f; };
const ABC = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
describe("proveniência de dados, na tela", () => {
  it("começa fechada e vazia; os arquivos ganham impressão digital e o manifesto antigo mostra o que mudou", async () => {
    const { container } = render(<ProvenienciaDeDados />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(container.querySelector("[data-arquivos]")).toBeNull();
    fireEvent.change(screen.getByLabelText("Arquivos de dados"), { target: { files: [arq("treino.csv", "abc"), arq("teste.csv", "outro")] } });
    await waitFor(() => expect(container.querySelectorAll("[data-arquivos] li")).toHaveLength(2));
    expect(screen.getByRole("status").textContent).toBe("2 arquivos com impressão digital."); expect(container.querySelector("[data-arquivos]")!.textContent).toContain(`treino.csv 3 B ${ABC}`);
    fireEvent.change(screen.getByLabelText(/^Manifesto antigo/), { target: { value: `${ABC}  antigo.csv\n${"0".repeat(64)}  teste.csv\n${"1".repeat(64)}  sumido.csv` } });
    const c = container.querySelector("[data-comparacao]")!; expect(c.getAttribute("data-comparacao")).toBe("diferente"); expect(c.querySelector("[role=status]")!.textContent).toBe("Os dados não são os mesmos: 1 mudou, 1 sumiu, 1 só mudou de nome; 0 conferem.");
    expect(c.querySelector("[data-lista=mudaram]")!.textContent).toContain("teste.csv"); expect(c.querySelector("[data-lista=faltam]")!.textContent).toContain("sumido.csv"); expect(c.querySelector("[data-lista=movidos]")!.textContent).toContain("antigo.csv agora é treino.csv");
  });
  it("manifesto sem arquivos escolhidos pede os arquivos; manifesto que não dá para ler avisa", () => {
    const { container } = render(<ProvenienciaDeDados />);
    fireEvent.change(screen.getByLabelText(/^Manifesto antigo/), { target: { value: `${ABC}  a.csv` } }); expect(container.textContent).toContain("Li 1 arquivo no manifesto. Agora escolha os arquivos de dados acima para comparar.");
    fireEvent.change(screen.getByLabelText(/^Manifesto antigo/), { target: { value: "nada" } }); expect(screen.getByRole("alert").textContent).toMatch(/^Não reconheci o manifesto/);
  });
});
