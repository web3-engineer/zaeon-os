// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import type { NoEstudo } from "@/lib/estudo/tipos";
import AnelEstudo from "./AnelEstudo";

const licao = (id: string, titulo: string) => ({ id, tipo: "licao", titulo, filhos: [] }) as unknown as NoEstudo;
const arvore = [
  { id: "m1", tipo: "modulo", titulo: "Fundamentos", filhos: [licao("l1", "Um"), licao("l2", "Dois")] },
  { id: "m2", tipo: "modulo", titulo: "Projeto final", filhos: [licao("l3", "Três")] },
] as unknown as NoEstudo[];
const anel = (extra: Partial<Parameters<typeof AnelEstudo>[0]> = {}) =>
  render(<AnelEstudo titulo="Estudo" arvore={arvore} feitas={new Set(["l1"])} atual="l2" fica={null} cena="dentro" convite="Vamos estudar." onPlay={() => undefined} onLicao={() => undefined} {...extra} />);
const pecaEmFoco = () => document.activeElement?.closest("[data-peca]")?.getAttribute("data-peca");

afterEach(cleanup);

describe("AnelEstudo (visual novo)", () => {
  it("cada lição é uma peça arredondada com o filete de luz; a fase leva o nome em curva", () => {
    const { container } = anel();
    expect(container.querySelectorAll("[data-peca] .z-vidro")).toHaveLength(3);
    expect(container.querySelectorAll("[data-peca] .z-filete")).toHaveLength(3);
    for (const p of container.querySelectorAll("[data-peca] .z-vidro")) expect(p.getAttribute("d")).toMatch(/^M.*Q.*A.*Z$/);
    expect([...container.querySelectorAll("textPath")].map((t) => t.textContent)).toEqual(["Fundamentos", "Projeto final"]);
    // a feita usa a cor cheia; a que falta, a de vidro
    const cheia = container.querySelector('[data-peca="l1"] .z-vidro')!.getAttribute("fill")!, vidro = container.querySelector('[data-peca="l2"] .z-vidro')!.getAttribute("fill")!;
    expect(cheia).not.toBe(vidro);
    expect([...container.querySelectorAll("radialGradient")].some((g) => g.id === cheia.slice(5, -1))).toBe(true);
  });
  it("as setas andam pelas lições e dão a volta; do Play, a primeira seta cai na lição atual", () => {
    const { container } = anel();
    const svg = container.querySelector("svg")!, play = container.querySelector<SVGGElement>("[data-play]")!;
    play.focus();
    fireEvent.keyDown(play, { key: "ArrowRight" });
    expect(pecaEmFoco()).toBe("l2");
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(pecaEmFoco()).toBe("l3");
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    expect(pecaEmFoco()).toBe("l1");
    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
    expect(pecaEmFoco()).toBe("l3");
    expect(svg.getAttribute("data-cena")).toBe("dentro");
  });
  it("Enter na peça abre a lição", () => {
    const onLicao = vi.fn();
    const { container } = anel({ onLicao });
    fireEvent.keyDown(container.querySelector('[data-peca="l3"] .z-licao')!, { key: "Enter" });
    expect(onLicao).toHaveBeenCalledWith("l3");
  });
});
