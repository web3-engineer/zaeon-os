// @vitest-environment jsdom
/** A volta da ponte de login na janela do app: junta o código com o segredo guardado e troca uma vez só. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { StrictMode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({ signIn: vi.fn(), codigo: "COD" as string | null }));
vi.mock("next-auth/react", () => ({ signIn: m.signIn }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: (k: string) => (k === "codigo" ? m.codigo : null) }) }));
vi.mock("@/components/main/ZaeonLogo", () => ({ default: () => null }));
import Page from "./page";

let foiPara = "";
beforeEach(() => {
  foiPara = ""; m.codigo = "COD"; m.signIn.mockReset();
  sessionStorage.clear();
  Object.defineProperty(window, "location", { configurable: true, value: { replace: (v: string) => { foiPara = v; } } });
});
afterEach(cleanup);
const guardar = (destino = "/research-lab") => sessionStorage.setItem("zaeon:app-login", JSON.stringify({ segredo: "SEGREDO", destino }));

describe("/login/app", () => {
  it("troca código + segredo pela sessão e segue para o destino — uma vez só, mesmo com o efeito rodando duas vezes", async () => {
    guardar();
    m.signIn.mockResolvedValue({ ok: true, error: null });
    render(<StrictMode><Page /></StrictMode>);
    await waitFor(() => expect(foiPara).toBe("/research-lab"));
    expect(m.signIn).toHaveBeenCalledTimes(1);
    expect(m.signIn).toHaveBeenCalledWith("app", { codigo: "COD", segredo: "SEGREDO", redirect: false });
    expect(sessionStorage.getItem("zaeon:app-login")).toBeNull();
  });
  it("destino guardado que aponta para fora do site é trocado pelo padrão", async () => {
    guardar("https://evil.io");
    m.signIn.mockResolvedValue({ ok: true, error: null });
    render(<Page />);
    await waitFor(() => expect(foiPara).toBe("/workstation"));
  });
  it("troca recusada mostra que venceu e apaga o segredo", async () => {
    guardar();
    m.signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
    render(<Page />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Essa entrada venceu" })).toBeTruthy());
    expect(foiPara).toBe("");
    expect(sessionStorage.getItem("zaeon:app-login")).toBeNull();
    expect(screen.getByRole("link", { name: "Voltar para a entrada" }).getAttribute("href")).toBe("/login");
  });
  it("sem segredo na janela (link aberto do nada) ou sem código, nem tenta", async () => {
    render(<Page />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Essa entrada venceu" })).toBeTruthy());
    cleanup();
    guardar(); m.codigo = null;
    render(<Page />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Essa entrada venceu" })).toBeTruthy());
    expect(m.signIn).not.toHaveBeenCalled();
  });
});
