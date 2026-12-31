// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import AnimacaoMatematica from "./AnimacaoMatematica";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const q = (s: string) => document.querySelector(s) as HTMLElement;
const escreve = (s: string, v: string) => fireEvent.change(q(s), { target: { value: v } });
describe("Animação matemática", () => {
  it("nasce fechada, desenha a curva e o controle de t muda o desenho", () => {
    render(<AnimacaoMatematica />);
    expect((q("[data-animacao-matematica]") as HTMLDetailsElement).open).toBe(false);
    const d0 = q("[data-curva]").getAttribute("d")!; expect(d0.startsWith("M")).toBe(true); expect(q("[data-t]").textContent).toBe("t = 0");
    fireEvent.change(screen.getByLabelText("Posição de t"), { target: { value: "0.5" } });
    expect(q("[data-t]").textContent).toBe("t = 3,14"); expect(q("[data-curva]").getAttribute("d")).not.toBe(d0);
  });
  it("erro na fórmula ou nos limites aparece em palavras e some o desenho", () => {
    render(<AnimacaoMatematica />);
    escreve("[data-formula]", "sen(x +"); expect(q("[data-avisos]").textContent).toContain("a fórmula termina no meio"); expect(q("[data-desenho]")).toBeNull();
    escreve("[data-formula]", "x^2"); expect(q("[data-avisos]")).toBeNull(); expect(q("[data-sem-t]")).not.toBeNull(); expect((screen.getByText("Tocar") as HTMLButtonElement).disabled).toBe(true);
    escreve("[data-xmax]", "-10"); expect(q("[data-avisos]").textContent).toContain("o x final precisa ser maior");
    escreve("[data-xmax]", "6"); escreve("[data-formula]", "raiz(-1 - x^2)"); expect(q("[data-sem-valores]")).not.toBeNull();
  });
  it("baixa um SVG animado com o nome da fórmula", async () => {
    let blob: Blob | null = null, nome = "";
    URL.createObjectURL = vi.fn((b: Blob) => { blob = b; return "blob:x"; }); URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { nome = this.download; });
    render(<AnimacaoMatematica />);
    fireEvent.click(screen.getByText("Baixar animação (SVG)"));
    expect(nome.endsWith(".svg")).toBe(true); expect(blob!.type).toBe("image/svg+xml"); expect(blob!.size).toBeGreaterThan(2000);
  });
});
