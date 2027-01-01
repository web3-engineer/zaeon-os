// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { AvisarQuandoPronta } from "./AvisarQuandoPronta";
import { CHAVE_AVISAR_PRONTO, CORPO_DO_AVISO, MARCA_DE_PRONTA } from "@/lib/chat/avisoDePronto";
import { EVT_TURNO_FIM } from "@/lib/onboarding/tourSala";

const criadas: { titulo: string; corpo?: string }[] = [];
function porNotification(permissao: NotificationPermission, resposta: NotificationPermission = permissao) {
  class N { static permission = permissao; static requestPermission = vi.fn(async () => { N.permission = resposta; return resposta; }); onclick: (() => void) | null = null; constructor(titulo: string, o?: NotificationOptions) { criadas.push({ titulo, corpo: o?.body }); } close() {} }
  vi.stubGlobal("Notification", N); return N;
}
const esconder = (sim: boolean) => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (sim ? "hidden" : "visible") }); };
const caixa = (c: HTMLElement) => c.querySelector("[data-avisar-pronta]") as HTMLInputElement;

beforeEach(() => { criadas.length = 0; localStorage.clear(); document.title = "Zaeon | Chat"; esconder(false); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); esconder(false); });

describe("avisar quando a resposta ficar pronta", () => {
  it("começa desligado e não pede permissão ao abrir; com a aba escondida, o título ganha a marca e perde ao voltar", () => {
    const N = porNotification("default"); const { container } = render(<AvisarQuandoPronta />);
    expect(caixa(container).checked).toBe(false); expect(N.requestPermission).not.toHaveBeenCalled();
    act(() => { window.dispatchEvent(new Event(EVT_TURNO_FIM)); }); expect(document.title).toBe("Zaeon | Chat");   // à vista: nada
    esconder(true); act(() => { window.dispatchEvent(new Event(EVT_TURNO_FIM)); window.dispatchEvent(new Event(EVT_TURNO_FIM)); });
    expect(document.title).toBe(`${MARCA_DE_PRONTA}Zaeon | Chat`); expect(criadas).toEqual([]);   // sem o sim da pessoa, nenhum aviso do sistema
    esconder(false); act(() => { document.dispatchEvent(new Event("visibilitychange")); }); expect(document.title).toBe("Zaeon | Chat");
  });
  it("ligar pede a permissão no clique; aceita, grava e o aviso sai sem texto da conversa", async () => {
    const N = porNotification("default", "granted"); const { container } = render(<AvisarQuandoPronta />);
    fireEvent.click(caixa(container));
    await waitFor(() => expect(caixa(container).checked).toBe(true));
    expect(N.requestPermission).toHaveBeenCalledTimes(1); expect(localStorage.getItem(CHAVE_AVISAR_PRONTO)).toBe("1"); expect(container.querySelector("[data-avisar-pronta-estado]")!.textContent).toMatch(/^Ligado/);
    esconder(true); act(() => { window.dispatchEvent(new Event(EVT_TURNO_FIM)); });
    expect(criadas).toEqual([{ titulo: "Zaeon", corpo: CORPO_DO_AVISO }]);
    fireEvent.click(caixa(container)); await waitFor(() => expect(caixa(container).checked).toBe(false)); expect(localStorage.getItem(CHAVE_AVISAR_PRONTO)).toBeNull();
  });
  it("recusada a permissão, não liga e explica; já bloqueada, a caixa fica desligada", async () => {
    porNotification("default", "denied"); const um = render(<AvisarQuandoPronta />);
    fireEvent.click(caixa(um.container));
    await waitFor(() => expect(um.container.querySelector("[data-avisar-pronta-estado]")!.textContent).toMatch(/bloqueando/));
    expect(caixa(um.container).checked).toBe(false); expect(caixa(um.container).disabled).toBe(true); expect(localStorage.getItem(CHAVE_AVISAR_PRONTO)).toBeNull();
  });
  it("navegador sem avisos do sistema: caixa desligada, e a marca no título continua valendo", () => {
    vi.stubGlobal("Notification", undefined); const { container } = render(<AvisarQuandoPronta />);
    expect(caixa(container).disabled).toBe(true); expect(container.querySelector("[data-avisar-pronta-estado]")!.textContent).toMatch(/não mostra avisos/);
    esconder(true); act(() => { window.dispatchEvent(new Event(EVT_TURNO_FIM)); }); expect(document.title.startsWith(MARCA_DE_PRONTA)).toBe(true);
  });
});
