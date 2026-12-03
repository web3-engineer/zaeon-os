// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock("@/components/estudos/CartaVitrine", () => ({ default: () => <div /> }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function definirDimensoes(el: HTMLElement, d: { scrollWidth: number; clientWidth: number; scrollLeft: number }) {
  Object.defineProperty(el, "scrollWidth", { configurable: true, get: () => d.scrollWidth });
  Object.defineProperty(el, "clientWidth", { configurable: true, get: () => d.clientWidth });
  Object.defineProperty(el, "scrollLeft", { configurable: true, get: () => d.scrollLeft, set: (v: number) => { d.scrollLeft = v; } });
}

describe("ConhecimentoShowcase — setas no começo e no fim do carrossel", () => {
  let menosAnimacao = false;

  beforeEach(() => {
    menosAnimacao = false;
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("reduce") ? menosAnimacao : false,
      addEventListener() {},
      removeEventListener() {},
    }));
  });

  it("desabilita ‹ no começo, habilita ambas no meio e desabilita › no fim (scroll e resize)", async () => {
    const { default: ConhecimentoShowcase } = await import("./ConhecimentoShowcase");
    const { container } = render(<ConhecimentoShowcase />);
    const faixa = container.querySelector("ul")!;
    const dims = { scrollWidth: 2000, clientWidth: 600, scrollLeft: 0 };
    definirDimensoes(faixa, dims);

    const prev = screen.getByRole("button", { name: "landing.knowledge_cards.prev" }) as HTMLButtonElement;
    const next = screen.getByRole("button", { name: "landing.knowledge_cards.next" }) as HTMLButtonElement;

    // Começo (scrollLeft = 0): ‹ desabilitada, › habilitada
    act(() => { fireEvent.scroll(faixa); });
    expect(prev.disabled).toBe(true);
    expect(prev.getAttribute("aria-disabled")).toBe("true");
    expect(next.disabled).toBe(false);
    expect(next.getAttribute("aria-disabled")).toBe("false");

    // Meio (scrollLeft = 500): ambas habilitadas
    dims.scrollLeft = 500;
    act(() => { fireEvent.scroll(faixa); });
    expect(prev.disabled).toBe(false);
    expect(prev.getAttribute("aria-disabled")).toBe("false");
    expect(next.disabled).toBe(false);
    expect(next.getAttribute("aria-disabled")).toBe("false");

    // Fim (scrollLeft = 1400 = 2000 - 600): › desabilitada, ‹ habilitada
    dims.scrollLeft = 1400;
    act(() => { fireEvent.scroll(faixa); });
    expect(prev.disabled).toBe(false);
    expect(prev.getAttribute("aria-disabled")).toBe("false");
    expect(next.disabled).toBe(true);
    expect(next.getAttribute("aria-disabled")).toBe("true");

    // Resize: janela larga o suficiente pra caber tudo → ambas desabilitadas
    dims.clientWidth = 2000;
    dims.scrollLeft = 0;
    act(() => { fireEvent(window, new Event("resize")); });
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(true);

    // Resize: janela volta a estreitar → ‹ desabilitada, › habilitada
    dims.clientWidth = 600;
    act(() => { fireEvent(window, new Event("resize")); });
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);
  });

  it("funciona igual com 'reduzir movimento' ligado", async () => {
    menosAnimacao = true;
    const { default: ConhecimentoShowcase } = await import("./ConhecimentoShowcase");
    const { container } = render(<ConhecimentoShowcase />);
    const faixa = container.querySelector("ul")!;
    const dims = { scrollWidth: 1800, clientWidth: 600, scrollLeft: 0 };
    definirDimensoes(faixa, dims);

    const prev = screen.getByRole("button", { name: "landing.knowledge_cards.prev" }) as HTMLButtonElement;
    const next = screen.getByRole("button", { name: "landing.knowledge_cards.next" }) as HTMLButtonElement;

    act(() => { fireEvent(window, new Event("resize")); });
    expect(prev.disabled).toBe(true);
    expect(prev.getAttribute("aria-disabled")).toBe("true");
    expect(next.disabled).toBe(false);

    dims.scrollLeft = 1200;
    act(() => { fireEvent.scroll(faixa); });
    expect(prev.disabled).toBe(false);
    expect(next.disabled).toBe(true);
    expect(next.getAttribute("aria-disabled")).toBe("true");
  });
});
