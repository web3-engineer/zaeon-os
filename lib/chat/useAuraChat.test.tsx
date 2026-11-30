// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { respostaStream } from "@/lib/chat/test-utils";

vi.mock("@/lib/chat/turnoRetomavel", async (o) => ({ ...(await o<any>()), esperarTurno: vi.fn() }));
import { esperarTurno } from "@/lib/chat/turnoRetomavel";
import { useAuraChat, chaveL0 } from "@/lib/chat/useAuraChat";

const S = '@@STRUCTURED@@{"nucleo":"Luz é onda e partícula"}';
beforeEach(() => { localStorage.clear(); (esperarTurno as any).mockReset(); });
afterEach(() => vi.restoreAllMocks());

describe("useAuraChat", () => {
  it("enviar: bolha do usuário + resposta estruturada; manda o escopo da conversa e o id da mensagem", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(respostaStream([S]) as any);
    const { result } = renderHook(() => useAuraChat({ scopeId: "aba1" }));
    await act(async () => { await result.current.enviar("o que é luz?"); });
    const [u, a] = result.current.mensagens;
    expect(u).toMatchObject({ role: "user", text: "o que é luz?" });
    expect(a).toMatchObject({ role: "assistant", text: "Luz é onda e partícula", answer: { nucleo: "Luz é onda e partícula" }, chegando: false });
    const body = JSON.parse((f.mock.calls[0][1] as any).body);
    expect(body.agentContext).toMatchObject({ activeTab: "sala-de-estudos", cartolinaScopeId: "aba1", cartolinaMsgId: a.id });
    expect(result.current.enviando).toBe(false);
  });
  it("histórico vai junto no 2º turno (sem mensagens de erro)", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockImplementation(async () => respostaStream([S]) as any);
    const { result } = renderHook(() => useAuraChat({ scopeId: "aba1" }));
    await act(async () => { await result.current.enviar("1"); });
    await act(async () => { await result.current.enviar("2"); });
    const hist = JSON.parse((f.mock.calls[1][1] as any).body).history;
    expect(hist.map((h: any) => h.role)).toEqual(["user", "model"]);
  });
  it("superfície pesquisa vai pro harness como pesquisa", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(respostaStream(["ok"]) as any);
    const { result } = renderHook(() => useAuraChat({ scopeId: "p", surface: "pesquisa" }));
    await act(async () => { await result.current.enviar("x"); });
    expect(JSON.parse((f.mock.calls[0][1] as any).body)).toMatchObject({ surface: "pesquisa", agentContext: { activeTab: "pesquisa" } });
  });
  it("ação do Studio chama onAcao com o tópico", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(respostaStream(['@@STUDIO_ACTION@@{"kind":"flashcards","topic":"luz","text":"Já faço"}']) as any);
    const onAcao = vi.fn();
    const { result } = renderHook(() => useAuraChat({ scopeId: "a", onAcao }));
    await act(async () => { await result.current.enviar("faz flashcards"); });
    expect(onAcao).toHaveBeenCalledWith(expect.objectContaining({ kind: "flashcards", topic: "luz" }));
    expect(result.current.mensagens[1].text).toBe("Já faço");
  });
  it("falha de rede vira bolha de erro (e não entra no histórico seguinte)", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useAuraChat({ scopeId: "a" }));
    await act(async () => { await result.current.enviar("x"); });
    expect(result.current.mensagens[1]).toMatchObject({ erro: true, text: "Sem conexão com a Aura agora." });
  });
  it("REENGATE: turno pendente no L0 (pessoa saiu) → polla e renderiza a resposta ao concluir", async () => {
    localStorage.setItem(chaveL0("estudos", "aba1"), JSON.stringify([
      { id: "u1", role: "user", text: "explica luz", at: 1 },
      { id: "a1", role: "assistant", text: "", turnId: "T9", pendente: true, at: 2 },
    ]));
    (esperarTurno as any).mockImplementation(async (_id: string, o: any) => {
      o.onParcial('@@PROGRESS@@{"fase":"draft","rotulo":"Escrevendo"}\n');
      return { tipo: "pronto", acumulado: S };
    });
    const { result } = renderHook(() => useAuraChat({ scopeId: "aba1" }));
    await waitFor(() => expect(result.current.mensagens[1]?.answer?.nucleo).toBe("Luz é onda e partícula"));
    expect((esperarTurno as any).mock.calls[0][0]).toBe("T9");
    expect(result.current.mensagens[1].pendente).toBe(false);
    expect(JSON.parse(localStorage.getItem(chaveL0("estudos", "aba1"))!)[1].pendente).toBe(false); // persistiu concluído
  });
  it("reengate que falhou vira mensagem amigável", async () => {
    localStorage.setItem(chaveL0("estudos", "a"), JSON.stringify([{ id: "a1", role: "assistant", text: "", turnId: "T", pendente: true, at: 1 }]));
    (esperarTurno as any).mockResolvedValue({ tipo: "sumiu" });
    const { result } = renderHook(() => useAuraChat({ scopeId: "a" }));
    await waitFor(() => expect(result.current.mensagens[0]?.erro).toBe(true));
  });
  it("L0 por conversa + limpar", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(respostaStream(["oi"]) as any);
    const { result, rerender } = renderHook(({ s }) => useAuraChat({ scopeId: s }), { initialProps: { s: "A" } });
    await act(async () => { await result.current.enviar("x"); });
    rerender({ s: "B" });
    await waitFor(() => expect(result.current.mensagens).toEqual([]));
    rerender({ s: "A" });
    await waitFor(() => expect(result.current.mensagens).toHaveLength(2));
    act(() => result.current.limpar());
    expect(localStorage.getItem(chaveL0("estudos", "A"))).toBe("[]");
  });
  it("L0 vazio + hidratar: a conversa começada fora (outro aparelho, o chat principal) aparece e vai no histórico", async () => {
    const hidratar = vi.fn(async () => [
      { id: "s1", role: "user" as const, text: "cria um estudo de crânio", at: 1 },
      { id: "s2", role: "assistant" as const, text: "Criei o estudo.", at: 2 },
    ]);
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(respostaStream([S]) as any);
    const { result } = renderHook(() => useAuraChat({ scopeId: "t1", hidratar }));
    await waitFor(() => expect(result.current.mensagens.map((x) => x.text)).toEqual(["cria um estudo de crânio", "Criei o estudo."]));
    expect(hidratar).toHaveBeenCalledTimes(1);
    await act(async () => { await result.current.enviar("e o occipital?"); });
    const hist = JSON.parse((f.mock.calls[0][1] as any).body).history;
    expect(hist.map((h: any) => h.parts[0].text)).toEqual(["cria um estudo de crânio", "Criei o estudo."]);
  });
  it("com L0 cheio, não hidrata; hidratação que chega depois de um envio não apaga nada", async () => {
    localStorage.setItem(chaveL0("estudos", "t2"), JSON.stringify([{ id: "u", role: "user", text: "já tenho", at: 1 }]));
    const hidratar = vi.fn(async () => [{ id: "x", role: "user" as const, text: "do servidor", at: 1 }]);
    const { result } = renderHook(() => useAuraChat({ scopeId: "t2", hidratar }));
    await waitFor(() => expect(result.current.mensagens).toHaveLength(1));
    expect(hidratar).not.toHaveBeenCalled();
    let solta!: (v: any) => void;
    const tarde = vi.fn(() => new Promise<any>((r) => { solta = r; }));
    vi.spyOn(globalThis, "fetch").mockResolvedValue(respostaStream([S]) as any);
    const h2 = renderHook(() => useAuraChat({ scopeId: "t3", hidratar: tarde }));
    await act(async () => { await h2.result.current.enviar("primeira"); });
    await act(async () => { solta([{ id: "x", role: "user", text: "velha", at: 1 }]); });
    expect(h2.result.current.mensagens.map((x) => x.text)).toEqual(["primeira", "Luz é onda e partícula"]);
  });
  it("mensagensDoTranscript: o L1 do servidor vira mensagens do chat (sem as marcas de artefato)", async () => {
    const { mensagensDoTranscript } = await import("@/lib/chat/useAuraChat");
    expect(mensagensDoTranscript([
      { id: "1", role: "user", text: "oi", at: "2026-11-29T12:00:00.000Z" },
      { id: "2", role: "assistant", text: "olá", at: "2026-11-29T12:00:01.000Z" },
      { id: "3", role: "assistant", text: "Mapa", meta: { bloco: { studioKind: "diagram", artifactId: "a1", title: "Mapa" } }, at: "2026-11-29T12:00:02.000Z" },
      { id: "4", role: "assistant", text: "  ", at: "2026-11-29T12:00:03.000Z" },
    ])).toEqual([
      { id: "1", role: "user", text: "oi", at: Date.parse("2026-11-29T12:00:00.000Z") },
      { id: "2", role: "assistant", text: "olá", at: Date.parse("2026-11-29T12:00:01.000Z") },
    ]);
  });
});
