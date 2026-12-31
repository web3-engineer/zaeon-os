// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { escalaDe, naSala } from "./telaGrande";

describe("telaGrande", () => {
  it("sem elemento ou sem escala no CSS, a escala é 1", () => {
    expect(escalaDe(null)).toBe(1);
    expect(escalaDe(document.createElement("div"))).toBe(1);
  });
  it("usa a escala que o navegador informa (currentCSSZoom)", () => {
    const el = document.createElement("div");
    Object.defineProperty(el, "currentCSSZoom", { value: 2 });
    expect(escalaDe(el)).toBe(2);
  });
  it("sem currentCSSZoom, multiplica o zoom do elemento e dos pais", () => {
    const pai = document.createElement("div"), filho = document.createElement("div");
    pai.appendChild(filho); document.body.appendChild(pai);
    const espia = vi.spyOn(window, "getComputedStyle").mockImplementation((e) => ({ zoom: e === pai ? "1.6" : e === filho ? "1.25" : "1" }) as unknown as CSSStyleDeclaration);
    expect(escalaDe(filho)).toBeCloseTo(2);
    espia.mockRestore(); pai.remove();
  });
  it("a medida da tela na língua da sala: divide pela escala; escala inválida não mexe", () => {
    expect(naSala(300, 2)).toBe(150);
    expect(naSala(300, 0)).toBe(300);
  });
});
