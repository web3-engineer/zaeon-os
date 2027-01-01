// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import QuadroDeDiagrama from "./QuadroDeDiagrama";

afterEach(cleanup);
const xy = (c: HTMLElement, id: string) => { const r = c.querySelector(`[data-no="${id}"] rect`)!; return `${r.getAttribute("x")},${r.getAttribute("y")}`; };
describe("quadro de diagrama, na tela", () => {
  it("começa fechado e vazio; traz do Mermaid, move pelo teclado e arrastando, renomeia, liga e tira", () => {
    const { container } = render(<QuadroDeDiagrama />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(container.querySelector("[data-quadro]")).toBeNull(); expect(screen.getByRole("status").textContent).toBe("Quadro vazio. Ponha um bloco ou traga um fluxograma.");
    fireEvent.change(screen.getByLabelText("Fluxograma em Mermaid"), { target: { value: "flowchart TD\n A[Começo] --> B[Fim]\n classDef x fill:#fff\n C[Solto]" } });
    fireEvent.click(screen.getByRole("button", { name: "Pôr no quadro" }));
    expect(screen.getByRole("status").textContent).toBe("3 blocos e 1 ligação; 1 bloco solto."); expect(container.querySelector("[data-avisos]")!.textContent).toBe("Linha 3 ficou de fora (grupo ou estilo): classDef x fill:#fff");
    expect([xy(container, "A"), xy(container, "B"), xy(container, "C")]).toEqual(["40,40", "40,160", "260,40"]); expect(container.querySelector("[data-painel]")).toBeNull();
    const c = container.querySelector('[data-no="C"]') as HTMLElement; fireEvent.focus(c); fireEvent.keyDown(c, { key: "ArrowDown" }); fireEvent.keyDown(c, { key: "ArrowRight" }); expect(xy(container, "C")).toBe("270,50");
    act(() => { for (const key of ["ArrowRight", "ArrowRight", "ArrowUp"]) c.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); }); expect(xy(container, "C")).toBe("290,40"); // três teclas no mesmo instante não perdem passo
    act(() => { for (const key of ["ArrowLeft", "ArrowLeft", "ArrowDown"]) c.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); }); expect(xy(container, "C")).toBe("270,50");
    const svg = container.querySelector("[data-quadro]") as SVGSVGElement; svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 720, height: 360, right: 720, bottom: 360, x: 0, y: 0, toJSON: () => ({}) });
    // o jsdom não tem PointerEvent com posição: um MouseEvent com o mesmo nome serve
    const ponteiro = (el: Element, tipo: string, clientX: number, clientY: number) => fireEvent(el, new MouseEvent(tipo, { bubbles: true, clientX, clientY }));
    ponteiro(container.querySelector('[data-no="A"]')!, "pointerdown", 50, 50); ponteiro(svg, "pointermove", 354, 123); ponteiro(svg, "pointerup", 354, 123); ponteiro(svg, "pointermove", 10, 10);
    expect(xy(container, "A")).toBe("340,110");
    fireEvent.change(screen.getByLabelText("Texto do bloco"), { target: { value: "Início" } }); expect(container.querySelector('[data-no="A"] text')!.textContent).toBe("Início");
    fireEvent.change(screen.getByLabelText("Ligar a"), { target: { value: "C" } }); fireEvent.change(screen.getByLabelText("Texto da seta"), { target: { value: "também" } }); fireEvent.click(screen.getByRole("button", { name: "Ligar" }));
    expect(container.querySelectorAll("[data-liga]")).toHaveLength(2); expect([...container.querySelectorAll("[data-ligas-do-bloco] li span")].map((s) => s.textContent)).toEqual(["Início para Fim", "Início para Solto (também)"]);
    fireEvent.click(screen.getByRole("button", { name: "Tirar a ligação de Início para Fim" })); expect(container.querySelectorAll("[data-liga]")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Tirar o bloco" })); expect(screen.getByRole("status").textContent).toBe("2 blocos e 0 ligações; 2 blocos soltos."); expect(container.querySelector("[data-painel]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Novo bloco" })); expect(container.querySelectorAll("[data-no]")).toHaveLength(3); expect((screen.getByLabelText("Texto do bloco") as HTMLInputElement).value).toBe("Novo bloco");
  });
});
