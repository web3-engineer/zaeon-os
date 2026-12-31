// @vitest-environment jsdom
/** #1026 (item 9) — a aba escondida ou parada não conta como "online", e a saída é avisada uma vez */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

let visivel = true;
const mudar = (v: boolean) => { visivel = v; document.dispatchEvent(new Event("visibilitychange")); };
const beacon = vi.fn((_url: string) => true);
let m: typeof import("./estouAqui"), parar = () => {};
beforeEach(async () => {
  vi.useFakeTimers(); vi.resetModules(); visivel = true; beacon.mockClear();
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (visivel ? "visible" : "hidden") });
  Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: beacon });
  m = await import("./estouAqui");
});
afterEach(() => { parar(); parar = () => {}; vi.useRealTimers(); });

it("aba escondida: a pergunta vai com fundo=1 (é o que deixava a pessoa online sem estar)", () => {
  expect(m.comFundo("/api/mensagens")).toBe("/api/mensagens");
  mudar(false);
  expect(m.comFundo("/api/mensagens")).toBe("/api/mensagens?fundo=1");
  expect(m.comFundo("/api/mensagens?resumo=2")).toBe("/api/mensagens?resumo=2&fundo=1");
});
it("escondeu → avisa uma vez; voltou → pergunta já", () => {
  const voltei = vi.fn(); parar = m.acompanharPresenca(voltei);
  mudar(false); window.dispatchEvent(new Event("pagehide"));
  expect(beacon.mock.calls).toEqual([[m.ROTA_SAIU]]);
  expect(voltei).not.toHaveBeenCalled();
  mudar(true);
  expect(voltei).toHaveBeenCalledTimes(1);
});
it("5 minutos sem mexer: sai; mexeu: volta na hora", () => {
  const voltei = vi.fn(); parar = m.acompanharPresenca(voltei);
  vi.advanceTimersByTime(m.PARADO_MS - 60_000);
  window.dispatchEvent(new Event("pointermove"));
  vi.advanceTimersByTime(m.PARADO_MS - 60_000);
  expect(beacon).not.toHaveBeenCalled();
  vi.advanceTimersByTime(120_000);
  expect(beacon).toHaveBeenCalledTimes(1);
  expect(m.comFundo("/x")).toBe("/x?fundo=1");
  window.dispatchEvent(new Event("keydown"));
  expect(voltei).toHaveBeenCalledTimes(1);
  expect(m.comFundo("/x")).toBe("/x");
});
it("sem quem ouvir (a tela saiu): não avisa mais", () => {
  m.acompanharPresenca(() => {})();
  mudar(false); vi.advanceTimersByTime(m.PARADO_MS * 2);
  expect(beacon).not.toHaveBeenCalled();
});
