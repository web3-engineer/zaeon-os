// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import ConfigMenu from "./ConfigMenu";
import { SincronizarModoLeve } from "@/components/sistema/SincronizarModoLeve";
import { EVT_MODO_LEVE, PREF_MODO_LEVE, _resetarCacheGpuModoLeve } from "@/lib/ui/modoLeve";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: null, status: "unauthenticated" }),
  signOut: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "pt" } }),
}));
vi.mock("@/components/ui/LanguageFlagToggle", () => ({ default: () => <div /> }));

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.modoLeve;
  _resetarCacheGpuModoLeve();
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.modoLeve;
  vi.unstubAllGlobals();
});

describe("ConfigMenu — seletor de Desempenho (Modo Leve)", () => {
  it("alterna Automático · Leve · Completo na gaveta Geral, grava em localStorage e aplica na hora", () => {
    const eventos: number[] = [];
    const ouvir = () => eventos.push(1);
    window.addEventListener(EVT_MODO_LEVE, ouvir);

    render(
      <SincronizarModoLeve>
        <ConfigMenu />
      </SincronizarModoLeve>
    );

    // Abre a engrenagem e a gaveta Geral
    fireEvent.click(screen.getByRole("button", { name: "siteNav.settings" }));
    fireEvent.click(screen.getByRole("button", { name: "siteNav.general" }));

    const grupo = screen.getByRole("radiogroup", { name: "configMenu.performanceGroup" });
    const radioAuto = within(grupo).getByRole("radio", { name: "configMenu.performanceAuto" });
    const radioLeve = within(grupo).getByRole("radio", { name: "configMenu.performanceLight" });
    const radioCheio = within(grupo).getByRole("radio", { name: "configMenu.performanceFull" });

    // Começa em Automático (desligado sem sinal forte)
    expect(radioAuto.getAttribute("aria-checked")).toBe("true");
    expect(document.documentElement.dataset.modoLeve).toBeUndefined();

    // Escolhe "Leve" → aplica na hora no html[data-modo-leve="1"]
    fireEvent.click(radioLeve);
    expect(radioLeve.getAttribute("aria-checked")).toBe("true");
    expect(localStorage.getItem(PREF_MODO_LEVE)).toBe("leve");
    expect(document.documentElement.dataset.modoLeve).toBe("1");

    // Escolhe "Completo" → remove na hora
    fireEvent.click(radioCheio);
    expect(radioCheio.getAttribute("aria-checked")).toBe("true");
    expect(localStorage.getItem(PREF_MODO_LEVE)).toBe("cheio");
    expect(document.documentElement.dataset.modoLeve).toBeUndefined();

    // Volta para "Automático" → limpa localStorage
    fireEvent.click(radioAuto);
    expect(radioAuto.getAttribute("aria-checked")).toBe("true");
    expect(localStorage.getItem(PREF_MODO_LEVE)).toBeNull();
    expect(eventos.length).toBe(3);

    window.removeEventListener(EVT_MODO_LEVE, ouvir);
  });
});
