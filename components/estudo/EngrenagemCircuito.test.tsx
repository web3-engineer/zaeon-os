// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { EngrenagemCircuito, FioCircuito } from "./EngrenagemCircuito";
import { CSS } from "./estilo";

afterEach(cleanup);

describe("EngrenagemCircuito", () => {
  it("feita gira devagar, agora mais rápido, depois fica parada", () => {
    const { container } = render(<><EngrenagemCircuito estado="feita" /><EngrenagemCircuito estado="agora" sentido={-1} /><EngrenagemCircuito estado="depois" /></>);
    const [f, a, d] = Array.from(container.querySelectorAll("svg g"));
    expect(f.getAttribute("class")).toBe("z-gira z-gira-feita");
    expect(a.getAttribute("class")).toBe("z-gira z-gira-agora z-gira-inverso");
    expect(d.getAttribute("class")).toBe("z-gira");
  });
  it("é decorativa; o módulo tem mais dentes e pode levar o número dentro", () => {
    const { container, getByText } = render(<EngrenagemCircuito estado="agora" tipo="modulo" numero="2" tam={26} />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("width")).toBe("26");
    expect(getByText("2")).toBeTruthy();
    expect(svg.querySelector("path")!.getAttribute("d")!.match(/L/g)!.length).toBe(10 * 4 - 1);
  });
  it("gradientes com ids únicos (várias na mesma página)", () => {
    const { container } = render(<><EngrenagemCircuito estado="feita" /><EngrenagemCircuito estado="feita" /></>);
    const ids = Array.from(container.querySelectorAll("radialGradient")).map((g) => g.id);
    expect(new Set(ids).size).toBe(2);
  });
});

describe("FioCircuito", () => {
  it("aceso: tronco, cotovelo, tronco que segue e as faíscas", () => {
    const { container } = render(<FioCircuito estado="feita" segue="agora" />);
    expect(container.querySelector(".z-tronco")).not.toBeNull();
    expect(container.querySelector(".z-cotovelo")).not.toBeNull();
    expect(container.querySelector(".z-segue")).not.toBeNull();
    expect(container.querySelectorAll(".z-faisca")).toHaveLength(3);
  });
  it("depois: pontilhado e sem faísca; o último irmão não segue", () => {
    const { container } = render(<FioCircuito estado="depois" segue={null} />);
    expect(container.querySelector(".z-faisca")).toBeNull();
    expect(container.querySelector(".z-segue")).toBeNull();
    expect(container.querySelector(".z-cotovelo path")!.getAttribute("stroke-dasharray")).toBeTruthy();
    expect((container.querySelector(".z-tronco") as HTMLElement).style.borderLeft).toContain("dotted");
  });
  it("o CSS só anima sem reduced-motion e pausa com a aba escondida", () => {
    // as declarações de animação de verdade (não só os seletores), dentro do bloco no-preference
    const bloco = CSS.match(/prefers-reduced-motion: no-preference\)\s*{([^}]*}[^}]*}[^}]*}[^}]*})/)?.[1] ?? "";
    expect(bloco).toMatch(/\.z-gira-feita\s*{\s*animation:\s*z-gira\s+9s\s+linear\s+infinite;/);
    expect(bloco).toMatch(/\.z-gira-agora\s*{\s*animation:\s*z-gira\s+4s\s+linear\s+infinite;/);
    expect(bloco).toMatch(/\.z-faisca\s*{\s*animation:\s*z-corre\s+var\(--z-dur,\s*3s\)\s+linear\s+infinite;/);
    expect(CSS).toMatch(/@keyframes z-gira\s*{/);
    expect(CSS).toMatch(/@keyframes z-corre\s*{/);
    expect(CSS).toMatch(/prefers-reduced-motion: reduce\) { \.z-faiscas { display: none; } }/);
    expect(CSS).toContain(".z-pausado .z-gira, .z-pausado .z-faisca { animation-play-state: paused; }");
  });
});
