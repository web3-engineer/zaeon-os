// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CadernoDaPesquisa from "./CadernoDaPesquisa";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe("caderno da pesquisa, na tela", () => {
  it("começa fechado e vazio; o exemplo organiza por tipo, mostra as ligações e o que ficou solto; baixa nos dois formatos", () => {
    const blobs: Blob[] = []; URL.createObjectURL = ((b: Blob) => { blobs.push(b); return "blob:x"; }) as never; URL.revokeObjectURL = (() => {}) as never;
    const nomes: string[] = []; vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { nomes.push(this.download); });
    const { container } = render(<CadernoDaPesquisa />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Usar notas de exemplo" }));
    expect(screen.getByRole("status").textContent).toBe("7 notas: 1 pergunta, 1 leitura, 1 decisão, 1 experimento, 2 achados, 1 revisão.");
    expect(container.querySelector('[data-nota="E1"]')!.textContent).toBe("E1 Três corridas a 60 °C, com e sem X. · citada por A1, R1"); expect(container.querySelector('[data-nota="A1"]')!.textContent).toContain("· liga a E1, P1");
    expect(container.querySelector("[data-soltos]")!.textContent).toBe("O que ficou solto (1)A2 é um achado sem evidência ligada: cite o experimento ou a leitura que o sustenta.");
    fireEvent.click(screen.getByRole("button", { name: "Baixar em Markdown" })); fireEvent.click(screen.getByRole("button", { name: "Baixar em JSON" }));
    expect(nomes[0]).toMatch(/caderno-da-pesquisa.*\.md$/); expect(nomes[1]).toMatch(/\.json$/); expect(blobs.map((b) => b.type)).toEqual(["text/markdown;charset=utf-8", "application/json"]);
  });
  it("texto sem tipo avisa como marcar; caderno bem ligado diz que nada ficou solto", () => {
    const { container } = render(<CadernoDaPesquisa />);
    fireEvent.change(screen.getByLabelText("Suas notas"), { target: { value: "anotações sem marca" } }); expect(screen.getByRole("alert").textContent).toMatch(/Comece cada linha pelo tipo/);
    fireEvent.change(screen.getByLabelText("Suas notas"), { target: { value: "Pergunta: X?\nLeitura: Y.\nAchado: Sim, por L1; responde P1." } });
    expect(container.querySelector("[data-soltos]")!.textContent).toMatch(/^O que ficou solto \(0\)Nada: /);
  });
  it("baixa o pacote em ZIP e avisa", async () => {
    let blob: Blob | null = null; URL.createObjectURL = ((b: Blob) => { blob = b; return "blob:x"; }) as never; URL.revokeObjectURL = (() => {}) as never;
    let nome = ""; vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { nome = this.download; });
    const { container } = render(<CadernoDaPesquisa />);
    fireEvent.click(screen.getByRole("button", { name: "Usar notas de exemplo" })); fireEvent.click(screen.getByRole("button", { name: "Baixar o pacote (ZIP)" }));
    await waitFor(() => expect(container.querySelector("[data-recado-pacote]")!.textContent).toBe("Pacote baixado."));
    expect(nome).toMatch(/pacote-da-pesquisa.*\.zip$/); expect(blob!.size).toBeGreaterThan(500);
  });
  it("perguntar ao caderno: o que fazer agora, por que uma nota e o que cai com ela", () => {
    const { container } = render(<CadernoDaPesquisa />);
    fireEvent.change(container.querySelector("textarea")!, { target: { value: "Pergunta: A dose menor mantém o efeito?\nLeitura: Silva 2021.\nExperimento: 30 amostras, por L1, para P1.\nAchado: Manteve em E1; responde P1.\nAchado: O custo caiu." } });
    const p = container.querySelector("[data-perguntar]") as HTMLDetailsElement; expect(p.open).toBe(false); expect(container.querySelector("[data-por-que]")).toBeNull();
    expect(container.querySelector("[data-e-agora]")!.textContent).toBe("O que fazer agoraLigar A2 ao experimento ou à leitura que o sustenta, ou fazer o experimento que falta.");
    fireEvent.change(screen.getByLabelText("Escolha uma nota"), { target: { value: "A1" } });
    expect(container.querySelector("[data-por-que]")!.textContent).toContain("A1 se apoia direto em E1, P1 e, por meio delas, em mais 1. Na cadeia há 2 notas de experimento ou leitura."); expect(container.querySelector("[data-por-que]")!.textContent).toContain("L1 (leitura), a 2 passos: Silva 2021.");
    fireEvent.change(screen.getByLabelText("Escolha uma nota"), { target: { value: "L1" } }); expect(container.querySelector("[data-e-se-cair]")!.textContent).toBe("E se L1 cair?2 notas dependem de L1: E1, A1. A1 ficaria sem nenhuma evidência de pé.");
  });
});
