// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { ReverConversa } from "./ReverConversa";
import type { MsgParaRever } from "@/lib/chat/reverConversa";

afterEach(cleanup);
const c: MsgParaRever[] = [
  { id: "u1", role: "user", text: "O que é entropia?" },
  { id: "a1", role: "assistant", text: "É uma medida de desordem.", passos: [{ rotulo: "Buscando fontes" }] },
  { id: "u2", role: "user", text: "E no gelo?" },
  { id: "a2", role: "assistant", text: "No gelo ela é menor." },
];

describe("ReverConversa", () => {
  it("com um turno só não aparece; com dois vem recolhido e começa no último", () => {
    expect(render(<ReverConversa conversa={c.slice(0, 2)} />).container.querySelector("[data-rever-conversa]")).toBeNull();
    cleanup();
    const r = render(<ReverConversa conversa={c} />), d = r.container.querySelector("[data-rever-conversa]") as HTMLDetailsElement;
    expect(d.open).toBe(false);
    expect(r.container.querySelector("[data-rever-posicao]")!.textContent).toBe("Turno 2 de 2");
    expect(r.container.querySelector("[data-rever-pedido]")!.textContent).toContain("E no gelo?");
    expect((r.container.querySelector("[data-rever-proximo]") as HTMLButtonElement).disabled).toBe(true);
  });
  it("anterior e próximo andam pelos turnos, mostram os passos e levam à mensagem", () => {
    const aoIr = vi.fn(), r = render(<ReverConversa conversa={c} aoIr={aoIr} />), q = (s: string) => r.container.querySelector(s) as HTMLElement;
    fireEvent.click(q("[data-rever-anterior]"));
    expect(q("[data-rever-posicao]").textContent).toBe("Turno 1 de 2"); expect(q("[data-rever-passos]").textContent).toBe("Buscando fontes");
    expect(q("[data-rever-resposta]").textContent).toContain("É uma medida de desordem."); expect((q("[data-rever-anterior]") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(q("[data-rever-ir]")); expect(aoIr).toHaveBeenCalledWith("a1");
    fireEvent.click(q("[data-rever-proximo]")); expect(q("[data-rever-posicao]").textContent).toBe("Turno 2 de 2"); expect(r.container.querySelector("[data-rever-passos]")).toBeNull();
  });
  it("pedido sem resposta diz isso e leva ao pedido", () => {
    const aoIr = vi.fn(), r = render(<ReverConversa conversa={[...c, { id: "u3", role: "user", text: "E no vapor?" }]} aoIr={aoIr} />);
    expect(r.container.querySelector("[data-rever-resposta]")!.textContent).toBe("Esse pedido ficou sem resposta.");
    fireEvent.click(r.container.querySelector("[data-rever-ir]")!); expect(aoIr).toHaveBeenCalledWith("u3");
  });
});
