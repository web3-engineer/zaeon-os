// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import ZaeonDocumentos from "./ZaeonDocumentos";
import { avisarEscrevendo, avisarMicrofone } from "@/lib/research/zaeonEventos";

const tema = vi.hoisted(() => ({ atual: "light" }));
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: tema.atual }) }));

vi.mock("@/components/agents/avatar/hooks", () => ({
  useManifesto: () => null,
  usePresenca: () => ({ sinal: "idle", boca: null }),
  useAmbienteAvatar: () => ({ reduzido: false, lite: false }),
}));

afterEach(() => { cleanup(); avisarEscrevendo(false); tema.atual = "light"; vi.useRealTimers(); vi.restoreAllMocks(); });

describe("painel da assistente", () => {
  it("acompanha conversa, leitura e microfone sem bloquear o início da gravação", async () => {
    const { rerender } = render(<ZaeonDocumentos persona="aura" />);
    expect(screen.getByText("Pronta para conversar")).toBeTruthy();
    act(() => avisarEscrevendo(true));
    expect(screen.getByText("Pensando")).toBeTruthy();
    rerender(<ZaeonDocumentos persona="aura" lendo />);
    expect(screen.getByText("Lendo seu documento")).toBeTruthy();
    await act(async () => { await avisarMicrofone(true); });
    expect(screen.getByText("Ouvindo você")).toBeTruthy();
    await act(async () => { await avisarMicrofone(false); });
    expect(screen.getByText("Lendo seu documento")).toBeTruthy();
  });

  it("alterna o uniforme e anima a piscada sem trocar a personagem", () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const { rerender, container } = render(<ZaeonDocumentos persona="aura" />);
    // a pose de frente usa os quadros "front-clasp" (os "clasp" sem "front" são da virada para a esquerda)
    const quadro = (estado: string) => container.querySelector(`.aura-pose[data-ativa="true"] img[src*="${estado}"]`) as HTMLImageElement;
    expect(quadro("light-front-clasp-idle").style.opacity).toBe("1");
    act(() => { vi.advanceTimersByTime(4200); });
    expect(quadro("light-front-clasp-blink").style.opacity).toBe("1");
    act(() => { vi.advanceTimersByTime(110); });
    expect(quadro("light-front-clasp-idle").style.opacity).toBe("1");
    tema.atual = "dark";
    rerender(<ZaeonDocumentos persona="aura" />);
    expect(quadro("dark-front-clasp-idle").style.opacity).toBe("1");
  });

  it("muda a postura ao ler e responder", () => {
    const { container, rerender } = render(<ZaeonDocumentos persona="aura" />);
    const ativa = () => container.querySelector('.aura-pose[data-ativa="true"]')?.getAttribute("data-posa");
    expect(ativa()).toBe("clasp");
    rerender(<ZaeonDocumentos persona="aura" lendo />);
    expect(ativa()).toBe("think");
    rerender(<ZaeonDocumentos persona="aura" />);
    act(() => avisarEscrevendo(true));
    expect(ativa()).toBe("think");
    rerender(<ZaeonDocumentos persona="aura" atividadeSimulada="pesquisando" />);
    expect(ativa()).toBe("type");
    expect(screen.getByText("Pesquisando na web")).toBeTruthy();
    rerender(<ZaeonDocumentos persona="aura" atividadeSimulada="escrevendo" />);
    expect(ativa()).toBe("type");
    rerender(<ZaeonDocumentos persona="aura" atividadeSimulada="perguntando" />);
    expect(ativa()).toBe("present");
  });

  it("acompanha a persona escolhida", () => {
    const { rerender } = render(<ZaeonDocumentos persona="aura" />);
    expect(screen.getByRole("img", { name: "Aura, personagem anime" })).toBeTruthy();
    rerender(<ZaeonDocumentos persona="nina" />);
    expect(screen.getByRole("img", { name: "Retrato de Nina" })).toBeTruthy();
  });
});
