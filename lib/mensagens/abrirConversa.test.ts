// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import { pedirAberturaDeConversa, consumirAberturaPendente } from "./abrirConversa";

beforeEach(() => sessionStorage.clear());

describe("abrir uma conversa das Mensagens de outra tela", () => {
  it("guarda o pedido, troca pra aba Mensagens; consumir devolve uma vez só", () => {
    const tabs: string[] = [];
    const ouvir = (e: Event) => tabs.push((e as CustomEvent<string>).detail);
    window.addEventListener("zaeon:set-tab", ouvir);
    pedirAberturaDeConversa({ agentKey: "aura", texto: "Quero pedir um estudo sobre " });
    window.removeEventListener("zaeon:set-tab", ouvir);
    expect(tabs).toEqual(["mensagens"]);
    expect(consumirAberturaPendente()).toEqual({ agentKey: "aura", texto: "Quero pedir um estudo sobre " });
    expect(consumirAberturaPendente()).toBeNull();
  });
  it("JSON quebrado ou sem agentKey → null (e limpa)", () => {
    sessionStorage.setItem("zaeon.mensagens.abrir", "{oi");
    expect(consumirAberturaPendente()).toBeNull();
    sessionStorage.setItem("zaeon.mensagens.abrir", JSON.stringify({ texto: "x" }));
    expect(consumirAberturaPendente()).toBeNull();
    expect(sessionStorage.getItem("zaeon.mensagens.abrir")).toBeNull();
  });
});
