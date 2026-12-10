// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { ESTILOS, ORDEM_ESTILOS } from ".";
import { EXEMPLOS_MAPA } from "@/lib/estudo/mapa/exemplos";
import { folhas, montarArvore } from "@/lib/estudo/mapa/mapa";
import type { MapaEstudo, NoMapa } from "@/lib/estudo/mapa/tipos";
import type { EstiloMapa } from "./comum";

afterEach(cleanup);

const cor = () => "#fff";
/** Torres e Linha desenham só os ramos de cima e as folhas deles (não os nós do meio) */
const SO_RAMOS_E_FOLHAS: EstiloMapa[] = ["torres", "linha"];

function esperado(estilo: EstiloMapa, m: MapaEstudo): number {
  const r = montarArvore(m)!;
  if (SO_RAMOS_E_FOLHAS.includes(estilo)) return r.filhos.length + r.filhos.reduce((s, t) => s + folhas(t).length, 0);
  return m.nos.length;
}

function semNaN(container: HTMLElement) {
  for (const el of Array.from(container.querySelectorAll("*"))) {
    for (const a of Array.from(el.attributes)) expect(a.value, `${el.tagName}[${a.name}]`).not.toMatch(/NaN|Infinity/);
  }
}

const n = (id: string, pai: string | null, nome = id): NoMapa => ({ id, pai, nome, tipo: "x", estado: "falta", peso: 1 });
const GRANDE: MapaEstudo = {
  titulo: "Grande", relacoes: [],
  nos: [n("r", null), ...Array.from({ length: 6 }, (_, i) => n(`t${i}`, "r", `ramo ${i}`)),
    ...Array.from({ length: 54 }, (_, i) => ({ ...n(`f${i}`, `t${i % 6}`, "item"), estado: (["feito", "agora", "falta", "falhou"] as const)[i % 4] }))],
};

describe.each(ORDEM_ESTILOS)("estilo %s", (estilo) => {
  const { Desenho } = ESTILOS[estilo];

  it.each(EXEMPLOS_MAPA.map((e) => [e.dominio, e.mapa] as const))("desenha o exemplo %s inteiro, sem NaN", (_d, mapa) => {
    const { container } = render(<Desenho mapa={mapa} corDoAutor={cor} />);
    expect(container.querySelector(`svg[data-estilo="${estilo}"]`)).not.toBeNull();
    expect(container.querySelectorAll("[data-no]")).toHaveLength(esperado(estilo, mapa));
    semNaN(container);
  });

  it("aguenta 60 nós com nomes repetidos", () => {
    const { container } = render(<Desenho mapa={GRANDE} corDoAutor={cor} />);
    expect(container.querySelectorAll("[data-no]")).toHaveLength(esperado(estilo, GRANDE));
    semNaN(container);
  });

  it("mapa só com a raiz: avisa que não há nada", () => {
    const { getByText } = render(<Desenho mapa={{ titulo: "x", nos: [n("r", null)], relacoes: [] }} corDoAutor={cor} />);
    expect(getByText("Nada para desenhar ainda")).toBeTruthy();
  });

  it("clique no nó avisa o id; nome longo cortado com o inteiro no title", () => {
    const longo = "a".repeat(90);
    const onNo = vi.fn();
    const mapa: MapaEstudo = { titulo: "x", relacoes: [], nos: [n("r", null), n("t", "r", "ramo"), n("folha", "t", longo)] };
    const { container } = render(<Desenho mapa={mapa} corDoAutor={cor} onNo={onNo} />);
    const g = container.querySelector('[data-no="folha"]')!;
    fireEvent.click(g);
    expect(onNo).toHaveBeenCalledWith("folha");
    expect(g.querySelector("title")!.textContent).toBe(longo);
    const visivel = Array.from(g.querySelectorAll("text")).map((t) => t.textContent ?? "").join("");
    expect(visivel).not.toContain(longo);
    expect(visivel).toMatch(/…$/);
  });
});
