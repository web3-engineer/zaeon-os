// @vitest-environment jsdom
/** Mensagens (P1): o selo da sidebar e o "a flag está ligada?" vêm do mesmo GET /api/mensagens?resumo=1. */
import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, waitFor, cleanup } from "@testing-library/react";
import { useMensagensResumo, abaMensagensBarrada } from "./useMensagensResumo";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("useMensagensResumo", () => {
  it("404 (flag desligada) → desligado, sem selo, e não pergunta de novo no foco", async () => {
    const f = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) }));
    vi.stubGlobal("fetch", f);
    const h = renderHook(() => useMensagensResumo());
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1));
    window.dispatchEvent(new Event("focus"));
    await new Promise((r) => setTimeout(r, 10));
    expect(f).toHaveBeenCalledTimes(1);
    expect(h.result.current).toEqual({ ligado: false, naoLidas: 0, pronto: true });
  });
  it("#936: { ligado: false } (flag desligada, sem 404) → desligado e não pergunta de novo no foco", async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ligado: false }) }));
    vi.stubGlobal("fetch", f);
    const h = renderHook(() => useMensagensResumo());
    await waitFor(() => expect(h.result.current).toEqual({ ligado: false, naoLidas: 0, pronto: true }));
    window.dispatchEvent(new Event("focus"));
    await new Promise((r) => setTimeout(r, 10));
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("200 → ligado com as não lidas; o foco da janela atualiza", async () => {
    let n = 3;
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ naoLidas: n }) }));
    vi.stubGlobal("fetch", f);
    const h = renderHook(() => useMensagensResumo());
    await waitFor(() => expect(h.result.current).toEqual({ ligado: true, naoLidas: 3, pronto: true }));
    expect(String((f.mock.calls[0] as unknown[])[0])).toBe("/api/mensagens?resumo=1");
    n = 5;
    window.dispatchEvent(new Event("focus"));
    await waitFor(() => expect(h.result.current.naoLidas).toBe(5));
  });
});

describe("abaMensagensBarrada (?tab=mensagens com a flag desligada)", () => {
  it("só barra a aba Mensagens, e só depois que o resumo respondeu desligado", () => {
    expect(abaMensagensBarrada("mensagens", { ligado: false, pronto: true })).toBe(true);
    expect(abaMensagensBarrada("mensagens", { ligado: false, pronto: false })).toBe(false);
    expect(abaMensagensBarrada("mensagens", { ligado: true, pronto: true })).toBe(false);
    expect(abaMensagensBarrada("escritorio", { ligado: false, pronto: true })).toBe(false);
  });
});
