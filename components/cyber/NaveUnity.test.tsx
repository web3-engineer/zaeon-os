// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NaveUnity from "./NaveUnity";
import { ROTA_CHEGADA, ROTA_NAVE_ATUAL, TIPO_NAVE } from "@/lib/cyber/naveUnity";
import { TIPO_TRAVESSIA } from "@/lib/cyber/travessia";
import { LAB_ENTRADA } from "@/lib/ui/loungeHub";

const nave = () => screen.queryByTitle(/^Nave do coworking/) as HTMLIFrameElement | null, jogo = () => screen.queryByTitle(/^Travessia/) as HTMLIFrameElement | null;
/** o que o jogo dentro do iframe manda, e o tempo que a página espera pra tirá-lo */
const diz = (de: HTMLIFrameElement | null, type: string, dados: object) => act(() => {
  window.dispatchEvent(new MessageEvent("message", { origin: location.origin, source: de!.contentWindow, data: { type, dados } })); vi.advanceTimersByTime(300);
});
const abrir = () => { const onErro = vi.fn(), irPara = vi.fn(); render(<NaveUnity traje="#45f0ff" onErro={onErro} irPara={irPara} />); return { onErro, irPara }; };

describe("NaveUnity", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("o portal troca a nave pela Travessia; terminar leva ao destino", () => {
    const { irPara } = abrir();
    diz(nave(), TIPO_NAVE, { evento: "portal" });
    expect(nave()).toBeNull(); expect(jogo()!.src).toContain("traje=45f0ff");
    diz(jogo(), TIPO_TRAVESSIA, { evento: "sair", seguir: true });
    expect(irPara).toHaveBeenCalledWith(ROTA_CHEGADA); expect(irPara).toHaveBeenCalledOnce();
  });
  it("“Voltar à nave” traz a nave de volta, e o portal funciona de novo", () => {
    const { irPara } = abrir();
    diz(nave(), TIPO_NAVE, { evento: "portal" }); diz(jogo(), TIPO_TRAVESSIA, { evento: "sair", seguir: false });
    expect(jogo()).toBeNull(); expect(irPara).not.toHaveBeenCalled();
    diz(nave(), TIPO_NAVE, { evento: "portal" }); expect(jogo()).not.toBeNull();
  });
  it("se a Travessia não abrir, a pessoa vai direto ao destino", () => {
    const { irPara } = abrir();
    diz(nave(), TIPO_NAVE, { evento: "portal" }); diz(jogo(), TIPO_TRAVESSIA, { evento: "erro" });
    expect(irPara).toHaveBeenCalledWith(ROTA_CHEGADA); expect(irPara).toHaveBeenCalledOnce();
  });
  it("se a nave não abrir, avisa a página; mensagem de outra janela não vale", () => {
    const { onErro } = abrir();
    act(() => { window.dispatchEvent(new MessageEvent("message", { origin: location.origin, source: window, data: { type: TIPO_NAVE, dados: { evento: "erro" } } })); });
    expect(onErro).not.toHaveBeenCalled();
    diz(nave(), TIPO_NAVE, { evento: "erro" }); expect(onErro).toHaveBeenCalledOnce();
  });
  it("os botões levam ao laboratório e à nave com amigos sem depender do jogo", () => {
    const { irPara } = abrir();
    fireEvent.click(screen.getByRole("button", { name: "Estudar" })); act(() => { vi.advanceTimersByTime(300); });
    fireEvent.click(screen.getByRole("button", { name: "Nave com amigos" })); act(() => { vi.advanceTimersByTime(300); });
    expect(irPara.mock.calls).toEqual([[LAB_ENTRADA], [ROTA_NAVE_ATUAL]]);
  });
});
