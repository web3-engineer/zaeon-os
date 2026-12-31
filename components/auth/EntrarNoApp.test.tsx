// @vitest-environment jsdom
/** A tela de confirmação no navegador: só pede o código com o clique, e entrega ao app pelo endereço zaeon://. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("next-auth/react", () => ({ signOut: m.signOut }));
vi.mock("@/components/main/ZaeonLogo", () => ({ default: () => null }));
import EntrarNoApp from "./EntrarNoApp";

const DESAFIO = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
const resposta = (status: number, corpo: unknown) => ({ ok: status < 400, status, json: async () => corpo }) as Response;
let foiPara = "";

beforeEach(() => {
  foiPara = "";
  m.signOut.mockReset();
  Object.defineProperty(window, "location", { configurable: true, value: { set href(v: string) { foiPara = v; }, get href() { return foiPara; } } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const abrir = () => render(<EntrarNoApp desafio={DESAFIO} nome="Ana" email="ana@zaeon.com" />);

describe("EntrarNoApp", () => {
  it("mostra a conta e não pede nada antes do clique", () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    abrir();
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByText(/ana@zaeon\.com/)).toBeTruthy();
    expect(f).not.toHaveBeenCalled();
    expect(foiPara).toBe("");
  });
  it("ao continuar, manda o desafio e abre o app com o código", async () => {
    const f = vi.fn().mockResolvedValue(resposta(200, { ok: true, codigo: "COD" }));
    vi.stubGlobal("fetch", f);
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Continuar no app" }));
    await waitFor(() => expect(foiPara).toBe("zaeon://entrar?codigo=COD"));
    expect(f).toHaveBeenCalledWith("/api/auth/app/codigo", expect.objectContaining({ method: "POST", body: JSON.stringify({ desafio: DESAFIO }) }));
    expect(screen.getByRole("heading", { name: "Volte para o app da Zaeon" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Abrir o app/ }).getAttribute("href")).toBe("zaeon://entrar?codigo=COD");
  });
  it("depois do prazo, para de oferecer o link do código", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resposta(200, { ok: true, codigo: "COD" })));
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Continuar no app" }));
    await waitFor(() => expect(screen.getByRole("link", { name: /Abrir o app/ })).toBeTruthy());
    await vi.advanceTimersByTimeAsync(56_000);
    expect(screen.getByRole("heading", { name: "Esse pedido venceu" })).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });
  it.each([
    [429, /Muitos pedidos/],
    [401, /sessão acabou/],
    [500, /Não consegui preparar/],
  ])("resposta %i vira um aviso e não abre o app", async (status, texto) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resposta(status, { ok: false })));
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Continuar no app" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(texto));
    expect(foiPara).toBe("");
    expect(screen.getByRole("button", { name: "Continuar no app" })).toBeTruthy();
  });
  it("sem rede, avisa", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("rede")));
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Continuar no app" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/Sem conexão/));
  });
  it("usar outra conta sai e volta para cá depois de entrar", () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Usar outra conta" }));
    expect(m.signOut).toHaveBeenCalledWith({ callbackUrl: `/login?callbackUrl=${encodeURIComponent(`/entrar-no-app?desafio=${DESAFIO}`)}` });
  });
});
