// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { OQueMuda } from "./OQueMuda";

afterEach(cleanup);

describe("OQueMuda", () => {
  it("vem fechado, conta o que entra e o que sai, e marca cada troca no lugar", () => {
    const r = render(<OQueMuda antes="O método foi aplicado em 30 alunos." depois="O método foi testado em 30 alunos da rede." />);
    const d = r.container.querySelector("details[data-o-que-muda]") as HTMLDetailsElement;
    expect(d.open).toBe(false); expect(d.querySelector("summary")!.textContent).toContain("4 palavras entram, 2 saem");
    expect([...d.querySelectorAll("[data-sai]")].map((e) => e.textContent)).toEqual(["aplicado ", "alunos."]);
    expect([...d.querySelectorAll("[data-entra]")].map((e) => e.textContent)).toEqual(["testado ", "alunos da rede."]);
    expect(d.querySelector("[data-o-que-muda-texto]")!.textContent).toBe("O método foi aplicado testado em 30 alunos. alunos da rede.");
  });
  it("sem diferença não aparece; uma palavra só usa o singular", () => {
    const r = render(<OQueMuda antes="igual" depois="igual" />);
    expect(r.container.firstChild).toBeNull();
    r.rerender(<OQueMuda antes="a b" depois="a c" />);
    expect(r.container.querySelector("summary")!.textContent).toContain("1 palavra entra, 1 sai");
  });
});
