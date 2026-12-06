// @vitest-environment jsdom
/** #919 PR 2 (itens 9 e 14): o navegador lê a Resposta certeira em partes e mostra cada etapa no card. */
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBoardEstudos } from "./useBoardEstudos";
import type { CardEstudo } from "@/lib/estudos/board";
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind() {}, members: { each() {} } }; } disconnect() {} } }));

const estudo: CardEstudo = { id: "e1", tipo: "estudo", x: 0, y: 0, w: 260, titulo: "A fotossíntese produz oxigênio?" };
const board = (cards: CardEstudo[] = [estudo]) => ({ id: "board-1", titulo: "Estudos", cards, rev: 0, papel: "dono", donoId: "eu" });
afterEach(() => { vi.unstubAllGlobals(); });

/** um corpo em partes que o teste solta linha por linha */
function corpoAosPoucos() {
  const enc = new TextEncoder();
  let ctrl!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start(c) { ctrl = c; } });
  return { body, mandar: (o: unknown) => ctrl.enqueue(enc.encode(`${JSON.stringify(o)}\n`)), fechar: () => ctrl.close() };
}

describe("Resposta certeira em partes (#919 PR 2)", () => {
  it("cada etapa aparece quando chega; no fim entram os cards novos e o progresso some", async () => {
    const corpo = corpoAosPoucos();
    const pedidos: RequestInit[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/gerar")) {
        pedidos.push(init!);
        return { ok: true, status: 200, headers: new Headers({ "content-type": "application/x-ndjson; charset=utf-8" }), body: corpo.body };
      }
      return { ok: true, json: async () => ({ board: board(), compartilhados: [] }) };
    }));
    const { result, unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(result.current.board?.id).toBe("board-1"));

    let fim!: Promise<string | null>;
    act(() => { fim = result.current.gerar("e1", "resposta"); });
    await waitFor(() => expect(pedidos).toHaveLength(1));
    expect(new Headers(pedidos[0].headers).get("accept")).toContain("application/x-ndjson");

    await act(async () => { corpo.mandar({ tipo: "etapa", etapa: "planejar" }); });
    await waitFor(() => expect(result.current.progresso.e1).toEqual([{ etapa: "planejar" }]));
    await act(async () => { corpo.mandar({ tipo: "etapa", etapa: "buscar" }); corpo.mandar({ tipo: "etapa", etapa: "ler", artigos: 4 }); });
    await waitFor(() => expect(result.current.progresso.e1).toEqual([{ etapa: "planejar" }, { etapa: "buscar" }, { etapa: "ler", artigos: 4 }]));
    expect(result.current.gerando.e1).toBe("resposta");

    const confirmacao: CardEstudo = { id: "c1", tipo: "confirmacao", x: 300, y: 0, w: 260, titulo: "Sim, a fotossíntese produz oxigênio.", pai: "e1" };
    await act(async () => { corpo.mandar({ tipo: "fim", board: board([estudo, confirmacao]), criados: 1 }); corpo.fechar(); });
    await expect(fim).resolves.toBeNull();
    expect(result.current.board?.cards.map((c) => c.id)).toEqual(["e1", "c1"]);
    expect(result.current.progresso.e1).toBeUndefined();
    expect(result.current.gerando.e1).toBeUndefined();
    unmount();
  });

  it("a mesma etapa repetida não aparece duas vezes", async () => {
    const corpo = corpoAosPoucos();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/gerar")
      ? { ok: true, status: 200, headers: new Headers({ "content-type": "application/x-ndjson" }), body: corpo.body }
      : { ok: true, json: async () => ({ board: board(), compartilhados: [] }) }));
    const { result, unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(result.current.board?.id).toBe("board-1"));
    act(() => { void result.current.gerar("e1", "resposta"); });
    await act(async () => { corpo.mandar({ tipo: "etapa", etapa: "escrever" }); corpo.mandar({ tipo: "etapa", etapa: "escrever" }); });
    await waitFor(() => expect(result.current.progresso.e1).toEqual([{ etapa: "escrever" }]));
    await act(async () => { corpo.fechar(); });
    unmount();
  });

  it("linha de erro: a mensagem volta para o card, com a etapa", async () => {
    const corpo = corpoAosPoucos();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/gerar")
      ? { ok: true, status: 200, headers: new Headers({ "content-type": "application/x-ndjson" }), body: corpo.body }
      : { ok: true, json: async () => ({ board: board(), compartilhados: [] }) }));
    const { result, unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(result.current.board?.id).toBe("board-1"));
    let fim!: Promise<string | null>;
    act(() => { fim = result.current.gerar("e1", "resposta"); });
    await act(async () => { corpo.mandar({ tipo: "erro", error: "A Resposta certeira não respondeu agora (etapa: buscar os artigos) — tente de novo.", etapa: "buscar" }); corpo.fechar(); });
    await expect(fim).resolves.toMatch(/etapa: buscar os artigos/);
    unmount();
  });

  it("a conexão cai antes do fim: avisa para tentar de novo (não fica girando)", async () => {
    const corpo = corpoAosPoucos();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/gerar")
      ? { ok: true, status: 200, headers: new Headers({ "content-type": "application/x-ndjson" }), body: corpo.body }
      : { ok: true, json: async () => ({ board: board(), compartilhados: [] }) }));
    const { result, unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(result.current.board?.id).toBe("board-1"));
    let fim!: Promise<string | null>;
    act(() => { fim = result.current.gerar("e1", "resposta"); });
    await act(async () => { corpo.mandar({ tipo: "etapa", etapa: "planejar" }); corpo.fechar(); });
    await expect(fim).resolves.toMatch(/conexão caiu/);
    expect(result.current.gerando.e1).toBeUndefined();
    unmount();
  });

  it("servidor antigo (um JSON só) continua funcionando", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/gerar")
      ? { ok: true, status: 200, headers: new Headers({ "content-type": "application/json" }), json: async () => ({ board: board(), criados: 0 }) }
      : { ok: true, json: async () => ({ board: board(), compartilhados: [] }) }));
    const { result, unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(result.current.board?.id).toBe("board-1"));
    let fim!: Promise<string | null>;
    act(() => { fim = result.current.gerar("e1", "resposta"); });
    await expect(fim).resolves.toBe("Nada novo pra ramificar.");
    unmount();
  });

  it("Gerar percurso não pede em partes", async () => {
    const pedidos: RequestInit[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/gerar")) { pedidos.push(init!); return { ok: true, status: 200, headers: new Headers({ "content-type": "application/json" }), json: async () => ({ board: board(), criados: 0 }) }; }
      return { ok: true, json: async () => ({ board: board(), compartilhados: [] }) };
    }));
    const { result, unmount } = renderHook(() => useBoardEstudos({ euId: "eu" }));
    await waitFor(() => expect(result.current.board?.id).toBe("board-1"));
    await act(async () => { await result.current.gerar("e1", "percurso"); });
    expect(new Headers(pedidos[0].headers).get("accept")).toBeNull();
    unmount();
  });
});
