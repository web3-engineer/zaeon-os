// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PalcoDoSlide from "./PalcoDoSlide";

afterEach(cleanup);
const slide = { titulo: "A ideia central", topicos: [{ id: "t1", texto: "Primeiro ponto" }, { id: "t2", texto: "Segundo ponto" }, { id: "t3", texto: "Ponto sem fala" }], frases: [] };
const monta = (p: Partial<Parameters<typeof PalcoDoSlide>[0]> = {}) => {
  const aoIr = vi.fn();
  const r = render(<PalcoDoSlide slide={slide} numero={2} total={6} alvo="t2" revelados={new Set(["titulo", "t1", "t2"])} legenda="a legenda" ponteiro falados={new Set(["titulo", "t1", "t2"])} aoIr={aoIr} {...p} />);
  return { aoIr, ...r };
};
const op = (alvo: string) => (document.querySelector(`[data-alvo="${alvo}"]`) as HTMLElement).style.opacity;
describe("palco do slide do vídeo do documento", () => {
  it("com o ponteiro: ponto de luz presente, o tópico da vez inteiro, o já dito recuado, o ainda não dito quase oculto", () => {
    monta();
    expect(screen.getByText("SLIDE 02 / 06")).toBeTruthy(); expect(document.querySelector("[data-ponteiro]")).toBeTruthy();
    expect(op("t2")).toBe("1"); expect(op("t1")).toBe("0.5"); expect(op("titulo")).toBe("0.5"); expect(op("t3")).toBe("0.18");
    expect(document.querySelector('[data-alvo="t2"]')!.getAttribute("aria-current")).toBe("true"); expect(screen.getByText("a legenda")).toBeTruthy();
  });
  it("sem o ponteiro: nada recua e o ponto some; sem legenda, ela não aparece", () => {
    monta({ ponteiro: false, legenda: null });
    expect(document.querySelector("[data-ponteiro]")).toBeNull(); expect(op("t1")).toBe("1"); expect(op("titulo")).toBe("1"); expect(op("t3")).toBe("0.18"); expect(screen.queryByText("a legenda")).toBeNull();
  });
  it("clicar num tópico que tem fala leva até ele; o que não tem fala não é botão", () => {
    const { aoIr } = monta();
    fireEvent.click(screen.getByRole("button", { name: /Primeiro ponto/ })); expect(aoIr).toHaveBeenCalledWith("t1");
    expect(screen.queryByRole("button", { name: /Ponto sem fala/ })).toBeNull(); expect(screen.getAllByRole("button")).toHaveLength(2);
  });
  it("o ponto de luz acompanha a troca de alvo sem quebrar quando o alvo não existe no slide", () => {
    const { rerender, aoIr } = monta();
    rerender(<PalcoDoSlide slide={slide} numero={2} total={6} alvo="nao-existe" revelados={new Set()} legenda={null} ponteiro falados={new Set()} aoIr={aoIr} />);
    expect(document.querySelector("[data-ponteiro]")).toBeNull();
    rerender(<PalcoDoSlide slide={slide} numero={2} total={6} alvo="titulo" revelados={new Set(["titulo"])} legenda={null} ponteiro falados={new Set()} aoIr={aoIr} />);
    expect(document.querySelector("[data-ponteiro]")).toBeTruthy(); expect(op("titulo")).toBe("1");
  });
});
