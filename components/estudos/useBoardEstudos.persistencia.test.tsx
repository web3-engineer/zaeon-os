// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBoardEstudos } from "./useBoardEstudos";
import type { CardEstudo } from "@/lib/estudos/board";
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind() {}, members: { each() {} } }; } disconnect() {} } }));

const card: CardEstudo = { id: "nota-1", tipo: "nota", x: 10, y: 20, w: 260, corpo: "Minha nota" };
const initial = () => ({ id: "board-1", titulo: "Estudos", cards: [{ ...card }], rev: 0, papel: "dono", donoId: "eu" });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("salvamento de posições", () => {
  it("mantém uma atualização periódica de reserva mesmo com tempo real configurado", async () => {
    vi.stubEnv("NEXT_PUBLIC_PUSHER_KEY", "test-key");
    vi.stubEnv("NEXT_PUBLIC_PUSHER_CLUSTER", "test-cluster");
    const interval = vi.spyOn(window, "setInterval");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ board: initial(), compartilhados: [] }) })));
    const { unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(interval.mock.calls.some(([, ms]) => ms === 30000)).toBe(true));
    unmount(); interval.mockRestore();
  });
  it("não troca silenciosamente para o board próprio quando o compartilhado não abre", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/board-2")
      ? { ok: false, status: 403 }
      : { ok: true, json: async () => ({ board: initial(), compartilhados: [] }) }));
    const { result, unmount } = renderHook(() => useBoardEstudos({ boardId: "board-2", euId: "eu" }));
    await waitFor(() => expect(result.current.erro).toBeTruthy());
    expect(result.current.board).toBeNull();
    unmount();
  });
  it("quem foi tirado do board sai dele na próxima leitura (revisão do #920)", async () => {
    let polling: (() => void) | undefined;
    const original = window.setInterval.bind(window);
    const interval = vi.spyOn(window, "setInterval").mockImplementation(((handler: TimerHandler, ms?: number) => {
      if (ms === 5000) polling = handler as () => void;
      return original(handler, ms);
    }) as typeof window.setInterval);
    let removido = false;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (removido && url.endsWith("/board-1")
      ? { ok: false, status: 404 }
      : { ok: true, json: async () => ({ board: initial(), compartilhados: [] }) })));
    const { result, unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(result.current.board?.id).toBe("board-1"));
    removido = true;
    await act(async () => { polling!(); });
    await waitFor(() => expect(result.current.board).toBeNull());
    expect(result.current.erro).toMatch(/não tem mais acesso/);
    unmount(); interval.mockRestore();
  });
  it("erro de rede na leitura não tira ninguém do board", async () => {
    let polling: (() => void) | undefined;
    const original = window.setInterval.bind(window);
    const interval = vi.spyOn(window, "setInterval").mockImplementation(((handler: TimerHandler, ms?: number) => {
      if (ms === 5000) polling = handler as () => void;
      return original(handler, ms);
    }) as typeof window.setInterval);
    let caiu = false;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (caiu && url.endsWith("/board-1")) throw new Error("rede");
      return { ok: true, json: async () => ({ board: initial(), compartilhados: [] }) };
    }));
    const { result, unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(result.current.board?.id).toBe("board-1"));
    caiu = true;
    await act(async () => { polling!(); });
    expect(result.current.board?.id).toBe("board-1");
    unmount(); interval.mockRestore();
  });
  it("ignora uma atualização atrasada do board que acabou de ser fechado", async () => {
    let polling: (() => void) | undefined;
    const original = window.setInterval.bind(window);
    const interval = vi.spyOn(window, "setInterval").mockImplementation(((handler: TimerHandler, ms?: number) => {
      if (ms === 5000) polling = handler as () => void;
      return original(handler, ms);
    }) as typeof window.setInterval);
    let resolver!: (v: unknown) => void;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.endsWith("/board-1")) return await new Promise((r) => { resolver = r; });
      if (url.endsWith("/board-2")) return { ok: true, json: async () => ({ board: { ...initial(), id: "board-2" } }) };
      return { ok: true, json: async () => ({ board: initial(), compartilhados: [] }) };
    }));
    const { result, unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(polling).toBeDefined());
    act(() => polling!());
    await act(async () => { await result.current.abrir("board-2"); });
    await waitFor(() => expect(result.current.board?.id).toBe("board-2"));
    await act(async () => resolver({ ok: true, json: async () => ({ board: initial() }) }));
    expect(result.current.board?.id).toBe("board-2");
    unmount(); interval.mockRestore();
  });
  it("não substitui uma revisão mais recente com a resposta atrasada de uma gravação", async () => {
    let polling: (() => void) | undefined;
    const original = window.setInterval.bind(window);
    const interval = vi.spyOn(window, "setInterval").mockImplementation(((handler: TimerHandler, ms?: number) => {
      if (ms === 5000) polling = handler as () => void;
      return original(handler, ms);
    }) as typeof window.setInterval);
    let resolverSalvar!: (v: unknown) => void;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "PATCH") return await new Promise((r) => { resolverSalvar = r; });
      if (url.endsWith("/board-1")) return { ok: true, json: async () => ({ board: { ...initial(), rev: 2, cards: [{ ...card, x: 300 }] } }) };
      return { ok: true, json: async () => ({ board: initial(), compartilhados: [] }) };
    }));
    const { result, unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(polling).toBeDefined());
    act(() => result.current.mudar([{ ...card, x: 150 }]));
    await waitFor(() => expect(resolverSalvar).toBeDefined());
    await act(async () => polling!());
    await waitFor(() => expect(result.current.board?.rev).toBe(2));
    await act(async () => resolverSalvar({ ok: true, json: async () => ({ board: { ...initial(), rev: 1, cards: [{ ...card, x: 150 }] } }) }));
    expect(result.current.board?.rev).toBe(2);
    await waitFor(() => expect(result.current.board?.cards[0]?.x).toBe(300));
    unmount(); interval.mockRestore();
  });
  it("não troca de board enquanto uma posição não puder ser salva", async () => {
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) => init?.method === "PATCH"
      ? { ok: false, status: 500 }
      : { ok: true, json: async () => ({ board: initial(), compartilhados: [] }) });
    vi.stubGlobal("fetch", fetcher);
    const { result, unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(result.current.board).not.toBeNull());
    act(() => result.current.mudar([{ ...card, x: 150 }]));
    await act(async () => { await result.current.abrir("board-2"); });
    expect(result.current.board?.id).toBe("board-1");
    expect(result.current.erroSalvar).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalledWith("/api/estudos/board/board-2", expect.anything());
    unmount();
  });
  it("preserva a posição mais recente se uma gravação anterior falhar", async () => {
    let resolver!: (v: unknown) => void;
    let patches = 0;
    let salvo = initial();
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        patches++;
        if (patches === 1) return await new Promise((r) => { resolver = r; });
        const body = JSON.parse(init.body as string);
        salvo = { ...salvo, cards: body.upsert, rev: salvo.rev + 1 };
        return { ok: true, json: async () => ({ board: salvo }) };
      }
      return { ok: true, json: async () => ({ board: salvo, compartilhados: [] }) };
    });
    vi.stubGlobal("fetch", fetcher);
    const { result, unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(result.current.board).not.toBeNull());
    act(() => result.current.mudar([{ ...card, x: 100 }]));
    await waitFor(() => expect(patches).toBe(1));
    act(() => result.current.mudar([{ ...card, x: 200 }]));
    await act(async () => resolver({ ok: false, status: 500 }));
    await act(async () => { await result.current.tentarSalvar(); });
    expect(salvo.cards[0]?.x).toBe(200);
    unmount();
  });
  it("avisa quando o servidor rejeita uma posição e permite tentar de novo", async () => {
    let stored = initial();
    let falhar = true;
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        if (falhar) return { ok: false, status: 500 };
        const body = JSON.parse(init.body as string);
        stored = { ...stored, cards: body.upsert, rev: stored.rev + 1 };
        return { ok: true, json: async () => ({ board: stored }) };
      }
      return { ok: true, json: async () => ({ board: stored, compartilhados: [] }) };
    });
    vi.stubGlobal("fetch", fetcher);
    const { result, unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(result.current.board).not.toBeNull());
    act(() => result.current.mudar([{ ...card, x: 150, y: 240 }]));
    await waitFor(() => expect(result.current.erroSalvar).toBeTruthy(), { timeout: 2000 });
    expect(stored.cards[0]!.x).toBe(10);
    falhar = false;
    await act(async () => { await result.current.tentarSalvar(); });
    expect(result.current.erroSalvar).toBeNull();
    unmount();
    const reopened = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(reopened.result.current.board?.cards[0]?.x).toBe(150));
    expect(reopened.result.current.board?.cards[0]?.y).toBe(240);
    reopened.unmount();
  });
});
