// @vitest-environment jsdom
/** estudo coletivo: o useAuraChat aceita o tema em foco (agentContext) e o recado da sala (systemContext) — opcionais */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { respostaStream } from "@/lib/chat/test-utils";
import { useAuraChat } from "@/lib/chat/useAuraChat";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("useAuraChat × contexto da sala", () => {
  it("com as opções: o tema em foco e o recado vão no pedido, sem perder o escopo", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(respostaStream(["ok"]) as any);
    const { result } = renderHook(() => useAuraChat({
      scopeId: "coletivo-s1", agentContext: { skillTopic: "calculo", skillNodeId: "n1", cartolinaScopeId: "tentou-trocar" }, systemContext: "só os temas liberados",
    }));
    await act(async () => { await result.current.enviar("me explica limite"); });
    const body = JSON.parse((f.mock.calls[0][1] as any).body);
    expect(body.agentContext).toMatchObject({ skillTopic: "calculo", skillNodeId: "n1", cartolinaScopeId: "coletivo-s1", activeTab: "sala-de-estudos" });
    expect(body.systemContext).toBe("só os temas liberados");
  });
  it("sem as opções: o pedido é o de sempre (sem systemContext nem chaves novas)", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(respostaStream(["ok"]) as any);
    const { result } = renderHook(() => useAuraChat({ scopeId: "aba1" }));
    await act(async () => { await result.current.enviar("x"); });
    const body = JSON.parse((f.mock.calls[0][1] as any).body);
    expect(body).not.toHaveProperty("systemContext");
    expect(Object.keys(body.agentContext).sort()).toEqual(["activeTab", "cartolinaMsgId", "cartolinaScopeId"]);
  });
});
