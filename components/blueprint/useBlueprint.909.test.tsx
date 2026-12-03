// @vitest-environment jsdom
// #909 item 9: "Montando…" e releitura rápida (~3 s, até ~60 s) assim que o pedido de estudo sai
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, renderHook, screen } from "@testing-library/react";

vi.mock("./PranchaBlueprint", () => ({ default: () => <div data-testid="prancha" /> }));
vi.mock("@/components/onboard/DicasRapidas", () => ({ default: () => null }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));

import SalaBlueprint from "./SalaBlueprint";
import { JANELA_MONTANDO_MS, RELER_MS, RELER_RAPIDO_MS, avisarPedidoEstudo, limparPedidoEstudo, useBlueprint } from "./useBlueprint";

const resumo = (id: string, updatedAt = new Date().toISOString()) => ({
  id, titulo: `Tema ${id}`, area: "ciencia", fase: 1, aguardandoMentor: false, criticosAbertos: 0, fasesAprovadas: 0, updatedAt,
});
const bp = (id: string) => ({
  id, scopeId: null, rev: 1, papel: "dono", updatedAt: new Date().toISOString(), compartilhado: 0,
  doc: { titulo: `Tema ${id}`, fixos: {}, criticos: [], passos: [], avaliacoes: [] },
});

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  limparPedidoEstudo();
});

afterEach(() => {
  cleanup();
  limparPedidoEstudo();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("#909 item 9 · Montando… e releitura rápida", () => {
  it("após pedido de estudo, mostra 'Montando…' (não 'NENHUM BLUEPRINT AINDA'), relê a cada ~3 s e abre quando o blueprint chega", async () => {
    let lista: ReturnType<typeof resumo>[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith("/api/blueprint?")) return new Response(JSON.stringify({ blueprints: lista }));
      const id = url.split("/").pop()!;
      return new Response(JSON.stringify({ blueprint: bp(id) }));
    });
    vi.stubGlobal("fetch", fetchMock);

    // pedido de estudo sai no chat ANTES da Sala montar
    avisarPedidoEstudo();
    render(<SalaBlueprint />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    expect(screen.getByText("Montando…")).toBeTruthy();
    expect(screen.queryByText(/NENHUM BLUEPRINT AINDA/)).toBeNull();

    const pedidosLista = () => fetchMock.mock.calls.filter((c) => String(c[0]).startsWith("/api/blueprint?")).length;
    expect(pedidosLista()).toBe(1);

    // após 3 s: relê rápido (muito antes dos 20 s)
    await act(async () => { await vi.advanceTimersByTimeAsync(RELER_RAPIDO_MS); });
    expect(pedidosLista()).toBe(2);
    expect(screen.getByText("Montando…")).toBeTruthy();

    // blueprint fica pronto e chega na próxima leitura (mais 3 s)
    lista = [resumo("bp-novo")];
    await act(async () => { await vi.advanceTimersByTimeAsync(RELER_RAPIDO_MS); });
    expect(pedidosLista()).toBe(3);
    expect(screen.getByTestId("prancha")).toBeTruthy();
    expect(screen.queryByText("Montando…")).toBeNull();

    // depois que chegou, volta para o intervalo normal de 20 s (não relê mais a cada 3 s)
    await act(async () => { await vi.advanceTimersByTimeAsync(RELER_RAPIDO_MS * 2); });
    expect(pedidosLista()).toBe(3);
    await act(async () => { await vi.advanceTimersByTimeAsync(RELER_MS); });
    expect(pedidosLista()).toBeGreaterThanOrEqual(4);
  });

  it("se nenhum blueprint chegar em até 60 s, encerra o 'Montando…' e volta ao intervalo normal", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ blueprints: [] })));
    vi.stubGlobal("fetch", fetchMock);

    avisarPedidoEstudo();
    const { result } = renderHook(() => useBlueprint());
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(result.current.montando).toBe(true);

    await act(async () => { await vi.advanceTimersByTimeAsync(JANELA_MONTANDO_MS + 100); });
    expect(result.current.montando).toBe(false);

    const antes = fetchMock.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(RELER_RAPIDO_MS * 2); });
    expect(fetchMock.mock.calls.length).toBe(antes);
  });
});

describe("#909 item 9 · quem já tem blueprint", () => {
  it("uma mensagem no chat não liga o 'Montando…' nem a releitura rápida", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith("/api/blueprint?")) return new Response(JSON.stringify({ blueprints: [resumo("bp-antigo")] }));
      return new Response(JSON.stringify({ blueprint: bp(url.split("/").pop()!) }));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<SalaBlueprint />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    const pedidosLista = () => fetchMock.mock.calls.filter((c) => String(c[0]).startsWith("/api/blueprint?")).length;
    const antes = pedidosLista();

    await act(async () => { avisarPedidoEstudo(); });
    expect(screen.queryByText("Montando…")).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(RELER_RAPIDO_MS * 3); });
    expect(pedidosLista()).toBe(antes); // nada de reler a cada 3 s
  });
});
