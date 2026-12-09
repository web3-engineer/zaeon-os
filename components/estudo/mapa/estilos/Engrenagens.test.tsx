// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import Engrenagens from "./Engrenagens";
import { CSS } from "../../estilo";
import type { MapaEstudo, NoMapa } from "@/lib/estudo/mapa/tipos";

afterEach(cleanup);

const n = (id: string, pai: string | null, estado: NoMapa["estado"] = "falta", nome = id): NoMapa => ({ id, pai, nome, tipo: "x", estado, peso: 1 });
// fase 1 feita, fase 2 com a lição de agora, fase 3 faltando (com um ponto dentro de pasta)
const MAPA: MapaEstudo = {
  titulo: "Solana", relacoes: [],
  nos: [n("r", null, "agora", "Solana do zero"),
    n("f1", "r", "feito", "Fundamento"), n("l1", "f1", "feito", "Contas"), n("p1", "l1", "feito", "lamports"),
    n("f2", "r", "agora", "Prova"), n("l2", "f2", "agora", "Programa"), n("p2", "l2", "feito", "anchor init"), n("p3", "l2", "agora", "instrução"),
    n("f3", "r", "falta", "Produto"), n("l3", "f3", "falta", "Front"), n("d3", "l3", "falta", "pasta"), n("p4", "d3", "falta", "wallet")],
};

const no = (c: HTMLElement, id: string) => c.querySelector(`[data-no="${id}"]`)!;

describe("Engrenagens (linha do tempo)", () => {
  it("fase = engrenagem com o número e o progresso; lição = engrenagem; ponto = chip", () => {
    const { container } = render(<Engrenagens mapa={MAPA} corDoAutor={() => "#fff"} />);
    expect(no(container, "f2").textContent).toContain("FASE 2");
    expect(no(container, "f2").textContent).toContain("1/2");
    expect(no(container, "f1").textContent).toContain("1/1");
    expect(no(container, "l2").querySelector(".z-gira")).not.toBeNull();
    expect(no(container, "p3").querySelector("rect")).not.toBeNull();
    // o ponto de dentro da pasta também aparece
    expect(no(container, "p4")).not.toBeNull();
  });

  it("gira e corre conforme o estado: feito devagar, agora rápido, falta parado e pontilhado", () => {
    const { container } = render(<Engrenagens mapa={MAPA} corDoAutor={() => "#fff"} />);
    expect(no(container, "l1").querySelector(".z-gira-feita")).not.toBeNull();
    expect(no(container, "l2").querySelector(".z-gira-agora")).not.toBeNull();
    expect(no(container, "l3").querySelector(".z-gira-feita, .z-gira-agora")).toBeNull();
    // halo do agora pulsa
    expect(no(container, "l2").querySelector(".z-mapa-pulsa")).not.toBeNull();
    // faíscas: rápidas no agora, nenhuma no que falta
    expect(container.querySelectorAll(".z-mapa-faisca-rapida").length).toBeGreaterThan(0);
    const fiosDaFalta = Array.from(container.querySelectorAll("path[stroke-dasharray='3 3']"));
    expect(fiosDaFalta.length).toBeGreaterThan(0);
  });

  it("a chegada só acende com o estudo inteiro feito", () => {
    const { container, rerender } = render(<Engrenagens mapa={MAPA} corDoAutor={() => "#fff"} />);
    expect(container.textContent).toContain("Chegada");
    expect(container.textContent).not.toContain("estudo concluído");
    const tudo: MapaEstudo = { ...MAPA, nos: MAPA.nos.map((x) => ({ ...x, estado: "feito" as const })) };
    rerender(<Engrenagens mapa={tudo} corDoAutor={() => "#fff"} />);
    expect(container.textContent).toContain("Chegada — estudo concluído");
  });

  it("as faíscas só andam sem reduced-motion e pausam com a aba escondida", () => {
    expect(CSS).toContain(".z-pausado .z-mapa-faisca { animation-play-state: paused; }");
    const semMov = CSS.indexOf("@media (prefers-reduced-motion: no-preference) {\n  .z-mapa-faisca");
    expect(semMov).toBeGreaterThan(-1);
    expect(CSS).toContain(".z-mapa-faisca { stroke-dasharray: 2 22; opacity: 0; }");
  });
});
