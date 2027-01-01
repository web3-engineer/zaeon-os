// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import ApontamentosDeRigor from "./ApontamentosDeRigor";
import { apontamentosDoTexto } from "@/lib/tcc/rigor";

afterEach(cleanup);
const secoes = [{ id: "m", titulo: "Método", corpo: "Estudo observacional com 240 adultos." }, { id: "r", titulo: "Resultados", corpo: "O café causa insônia. O tratamento sempre funciona." }] as unknown as Parameters<typeof apontamentosDoTexto>[0];

describe("apontamentos de rigor na tela do trabalho", () => {
  it("sem apontamento e sem retratado não desenha nada", () => {
    expect(render(<ApontamentosDeRigor />).container.innerHTML).toBe(""); cleanup();
    expect(render(<ApontamentosDeRigor apontamentos={[]} retratadasFora={0} />).container.innerHTML).toBe("");
  });

  it("lista a frase, a seção e o conselho, fechado por padrão", () => {
    const a = apontamentosDoTexto(secoes), c = render(<ApontamentosDeRigor apontamentos={a} retratadasFora={1} />).container, d = c.querySelector("[data-apontamentos-de-rigor]") as HTMLDetailsElement;
    expect(d.open).toBe(false); expect(d.querySelector("summary")!.textContent).toBe(`${a.length} frases do seu texto pedem cuidado`);
    expect([...c.querySelectorAll("[data-apontamento]")].map((e) => e.getAttribute("data-apontamento"))).toEqual(a.map((x) => x.tipo));
    expect(c.textContent).toContain("em Resultados"); expect(c.textContent).toContain("O café causa insônia."); expect(c.textContent).toContain(a[0].conselho);
    expect(c.querySelector("[data-retratadas]")!.textContent).toContain("Um artigo retratado");
  });

  it("só retratado também aparece, com o título certo", () => {
    const c = render(<ApontamentosDeRigor apontamentos={[]} retratadasFora={2} />).container;
    expect(c.querySelector("summary")!.textContent).toBe("Fontes deixadas de fora"); expect(c.querySelector("[data-retratadas]")!.textContent).toContain("2 artigos retratados");
  });
});
