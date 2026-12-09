// @vitest-environment jsdom
/** a conversa do board sem Pusher: RELÊ de 5 em 5 s — o que o colega escreveu chega (e vira balão) sem recarregar */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { RELER_SEM_TEMPO_REAL_MS, novasDosOutros, useFalaNoBoard } from "./useFalaNoBoard";
import type { FalaWire } from "@/lib/estudos/falaBoard";

const AGORA = Date.parse("2026-12-08T12:00:00Z");
const fala = (id: string, userId: string, texto: string, segAtras = 0): FalaWire =>
  ({ id, userId, nome: userId === "u1" ? "Ana" : "Giulia", texto, em: new Date(AGORA - segAtras * 1000).toISOString() });

/** o servidor: GET devolve o que estiver em `respostas` (a 1ª, a 2ª…; a última se repete); "falha" = 500 */
function servidor(respostas: (FalaWire[] | "falha")[]) {
  let i = 0;
  return vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
    const r = respostas[Math.min(i++, respostas.length - 1)];
    return r === "falha" ? new Response("{}", { status: 500 }) : new Response(JSON.stringify({ falas: r }));
  });
}
const passar = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const visibilidade = (v: "visible" | "hidden") => Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(AGORA); visibilidade("visible"); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("novasDosOutros", () => {
  it("só o que não estava na tela, dos outros, e recente", () => {
    const naTela = [fala("m1", "u2", "oi", 30)];
    const relidas = [fala("m1", "u2", "oi", 30), fala("m2", "u1", "minha", 5), fala("m3", "u2", "nova", 3), fala("m4", "u2", "velha", 120)];
    expect(novasDosOutros(relidas, naTela, "u1", AGORA).map((f) => f.id)).toEqual(["m3"]);
  });
});

describe("useFalaNoBoard — releitura sem Pusher", () => {
  it("a mensagem do colega chega sozinha em 5 s e vira balão (o histórico, não)", async () => {
    const f = servidor([[fala("m1", "u2", "oi", 30)], [fala("m1", "u2", "oi", 30), fala("m2", "u2", "bora estudar?", 2)]]);
    const { result } = renderHook(() => useFalaNoBoard({ boardId: "b1", euId: "u1", euNome: "Ana" }));
    await passar(0);
    expect(result.current.falas.map((x) => x.texto)).toEqual(["oi"]);
    expect(result.current.baloes).toEqual({});
    await passar(RELER_SEM_TEMPO_REAL_MS);
    expect(result.current.falas.map((x) => x.texto)).toEqual(["oi", "bora estudar?"]);
    expect(result.current.baloes.u2?.texto).toBe("bora estudar?");
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("o histórico que falhou duas vezes se refaz na releitura, sem balão", async () => {
    servidor(["falha", "falha", [fala("m1", "u2", "oi", 2)]]);
    const { result } = renderHook(() => useFalaNoBoard({ boardId: "b1", euId: "u1", euNome: "Ana" }));
    await passar(3_000);   // 1ª leitura + a nova tentativa em 3 s: as duas falham
    expect(result.current.erroHistorico).toBe(true);
    await passar(RELER_SEM_TEMPO_REAL_MS);
    expect(result.current.erroHistorico).toBe(false);
    expect(result.current.falas.map((x) => x.texto)).toEqual(["oi"]);
    expect(result.current.baloes).toEqual({});
  });

  it("aba escondida não relê", async () => {
    const f = servidor([[fala("m1", "u2", "oi", 30)]]);
    renderHook(() => useFalaNoBoard({ boardId: "b1", euId: "u1", euNome: "Ana" }));
    await passar(0);
    visibilidade("hidden");
    await passar(RELER_SEM_TEMPO_REAL_MS * 3);
    expect(f).toHaveBeenCalledTimes(1);
  });
});
