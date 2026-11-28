// @vitest-environment jsdom
/**
 * Mensagens (P1): ler um canal no ESCRITÓRIO também anda o cursor (senão o que foi lido lá fica "não lido" nas
 * Mensagens). Com a flag desligada a rota responde 404 e o hook para de tentar (sem ruído a cada mensagem).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, cleanup } from "@testing-library/react";
import { useMarcarLidaNoEscritorio, _reiniciarParaTeste } from "./useMarcarLidaNoEscritorio";

const C1 = "c".repeat(24);
beforeEach(() => { vi.useFakeTimers(); _reiniciarParaTeste(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("useMarcarLidaNoEscritorio", () => {
  it("canal aberto e visível: marca como lido (com espera), e de novo quando chega mensagem", async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200 }));
    vi.stubGlobal("fetch", f);
    const h = renderHook(({ n }) => useMarcarLidaNoEscritorio(C1, true, n), { initialProps: { n: 3 } });
    expect(f).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1600);
    expect(f).toHaveBeenCalledWith(`/api/canal/${C1}/lida`, { method: "POST" });
    h.rerender({ n: 4 });
    await vi.advanceTimersByTimeAsync(1600);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("tela escondida ou sem canal → não marca", async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200 }));
    vi.stubGlobal("fetch", f);
    renderHook(() => useMarcarLidaNoEscritorio(C1, false, 3));
    renderHook(() => useMarcarLidaNoEscritorio(null, true, 3));
    await vi.advanceTimersByTimeAsync(2000);
    expect(f).not.toHaveBeenCalled();
  });
  it("flag desligada (404) → para de tentar", async () => {
    const f = vi.fn(async () => ({ ok: false, status: 404 }));
    vi.stubGlobal("fetch", f);
    const h = renderHook(({ n }) => useMarcarLidaNoEscritorio(C1, true, n), { initialProps: { n: 1 } });
    await vi.advanceTimersByTimeAsync(1600);
    h.rerender({ n: 2 });
    await vi.advanceTimersByTimeAsync(1600);
    expect(f).toHaveBeenCalledTimes(1);
  });
});
