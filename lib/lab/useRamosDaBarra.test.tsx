// @vitest-environment jsdom
/**
 * #938 · O grupo da barra com o mouse em cima: abre na hora, fecha só depois de uma espera — rolar a lista com a
 * roda do mouse (ou escorregar o mouse) não a fecha mais. E a altura da lista é medida do espaço que sobra.
 */
import { act, cleanup, render, renderHook } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ESPERA_FECHAR_MS, RAMO_MINIMO, tetoDoRamo } from "./ramosDaBarra";
import { useAlturaDoRamo, useGrupoEmFoco } from "./useRamosDaBarra";

describe("#938 · useGrupoEmFoco", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("entrar abre na hora", () => {
    const { result } = renderHook(() => useGrupoEmFoco());
    act(() => result.current.abrir("sala"));
    expect(result.current.emFoco).toBe("sala");
  });

  it("sair só fecha depois da espera", () => {
    const { result } = renderHook(() => useGrupoEmFoco());
    act(() => result.current.abrir("sala"));
    act(() => result.current.fecharDepois("sala"));
    act(() => { vi.advanceTimersByTime(ESPERA_FECHAR_MS - 1); });
    expect(result.current.emFoco).toBe("sala");
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current.emFoco).toBeNull();
  });

  it("voltar antes da espera cancela o fechamento (o rolar da lista que 'saía' por um instante)", () => {
    const { result } = renderHook(() => useGrupoEmFoco());
    act(() => result.current.abrir("sala"));
    act(() => result.current.fecharDepois("sala"));
    act(() => { vi.advanceTimersByTime(100); });
    act(() => result.current.abrir("sala"));
    act(() => { vi.advanceTimersByTime(ESPERA_FECHAR_MS * 2); });
    expect(result.current.emFoco).toBe("sala");
  });

  it("ir para outro grupo troca NA HORA — nunca as duas listas abertas juntas", () => {
    const { result } = renderHook(() => useGrupoEmFoco());
    act(() => result.current.abrir("aura"));
    act(() => result.current.fecharDepois("aura"));
    act(() => result.current.abrir("sala"));
    expect(result.current.emFoco).toBe("sala");
    // o fechamento atrasado da Aura não fecha a Sala
    act(() => { vi.advanceTimersByTime(ESPERA_FECHAR_MS * 2); });
    expect(result.current.emFoco).toBe("sala");
  });

  it("fecharJa (a barra fechou) fecha sem esperar", () => {
    const { result } = renderHook(() => useGrupoEmFoco());
    act(() => result.current.abrir("aura"));
    act(() => result.current.fecharJa());
    expect(result.current.emFoco).toBeNull();
  });
});

describe("#938 · useAlturaDoRamo", () => {
  afterEach(cleanup);
  function Barra({ celular }: { celular: boolean }) {
    const ref = useRef<HTMLDivElement>(null);
    useAlturaDoRamo(ref, celular);
    return (
      <div ref={ref} data-testid="barra">
        <button>Aura</button>
        <div data-ramo="">lista</div>
        <button>Escritório</button>
      </div>
    );
  }

  // #998 (item 8): não cabe nem o mínimo → a lista abre inteira e quem rola é só a barra (antes: o mínimo, com um scroll
  // dentro do outro e os itens cortados)
  it("sem espaço nem para o mínimo, a lista abre inteira (um scroll só)", () => {
    // jsdom não tem layout (tudo mede 0): sobra 0 px
    const { getByTestId } = render(<Barra celular={false} />);
    expect(getByTestId("barra").style.getPropertyValue("--ramo-max")).toBe("none");
  });

  it("no celular também", () => {
    const { getByTestId } = render(<Barra celular />);
    expect(getByTestId("barra").style.getPropertyValue("--ramo-max")).toBe("none");
  });

  it("tetoDoRamo: a partir do mínimo, a lista usa o que sobra, até o teto", () => {
    expect(tetoDoRamo(RAMO_MINIMO.computador - 1, false)).toBe("none");
    expect(tetoDoRamo(RAMO_MINIMO.computador, false)).toBe("160px");
    expect(tetoDoRamo(RAMO_MINIMO.celular - 1, true)).toBe("none");
    expect(tetoDoRamo(2000, true)).toBe("420px");
  });

  it("com espaço sobrando, a lista usa o que sobra", () => {
    const proto = HTMLElement.prototype;
    const alto = Object.getOwnPropertyDescriptor(proto, "clientHeight");
    Object.defineProperty(proto, "clientHeight", { configurable: true, get() { return this.dataset?.testid === "barra" ? 559 : 0; } });
    // conteúdo: Aura no topo (0), Escritório termina em 376 → 376 px, dos quais 100 são da lista JÁ aberta
    // (ela não conta como "fixo": o fixo é 276)
    const rect = vi.spyOn(proto, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const bottom = this.textContent === "Escritório" ? 376 : 0;
      const height = this.hasAttribute?.("data-ramo") ? 100 : 0;
      return { top: 0, bottom, height, left: 0, right: 0, width: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    try {
      const { getByTestId } = render(<Barra celular={false} />);
      // 559 − (376 − 100) − 12 (o vão) = 271
      expect(getByTestId("barra").style.getPropertyValue("--ramo-max")).toBe("271px");
    } finally {
      rect.mockRestore();
      if (alto) Object.defineProperty(proto, "clientHeight", alto);
    }
  });

  it("um item que aparece depois (o botão das Mensagens) faz medir de novo", async () => {
    function BarraComExtra({ extra }: { extra: boolean }) {
      const ref = useRef<HTMLDivElement>(null);
      useAlturaDoRamo(ref, false);
      return (
        <div ref={ref} data-testid="barra">
          <button>Aura</button>
          <div data-ramo="">lista</div>
          <button>Escritório</button>
          {extra && <button>Mensagens</button>}
        </div>
      );
    }
    const proto = HTMLElement.prototype;
    const alto = Object.getOwnPropertyDescriptor(proto, "clientHeight");
    Object.defineProperty(proto, "clientHeight", { configurable: true, get() { return this.dataset?.testid === "barra" ? 559 : 0; } });
    const rect = vi.spyOn(proto, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const bottom = this.textContent === "Escritório" ? 276 : this.textContent === "Mensagens" ? 326 : 0;
      return { top: 0, bottom, height: 0, left: 0, right: 0, width: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    try {
      const { getByTestId, rerender } = render(<BarraComExtra extra={false} />);
      expect(getByTestId("barra").style.getPropertyValue("--ramo-max")).toBe("271px");
      rerender(<BarraComExtra extra />);
      await act(async () => { await Promise.resolve(); });
      // 559 − 326 − 12 = 221: a lista encolhe para o botão novo caber
      expect(getByTestId("barra").style.getPropertyValue("--ramo-max")).toBe("221px");
    } finally {
      rect.mockRestore();
      if (alto) Object.defineProperty(proto, "clientHeight", alto);
    }
  });
});
