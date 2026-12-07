// @vitest-environment jsdom
/** #927 · no lugar da tela branca "Application error": recarrega sozinha se faltou pedaço do site; senão, aviso da Zaeon. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { TelaDeErro } from "./TelaDeErro";
import ErroDaTela from "@/app/error";
import { CHAVE_RECARGA } from "@/lib/ui/versaoNova";

const reload = vi.fn();
const chunk = () => Object.assign(new Error("Loading chunk 60908 failed."), { name: "ChunkLoadError" });

beforeEach(() => {
  reload.mockReset();
  Object.defineProperty(window, "location", { configurable: true, value: { ...window.location, reload } });
  sessionStorage.clear();
});
afterEach(() => { cleanup(); });

describe("#927 · TelaDeErro", () => {
  it("pedaço que sumiu (deploy novo): recarrega sozinha uma vez e mostra Atualizando", () => {
    render(<TelaDeErro error={chunk()} />);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toBe("Atualizando a Zaeon…");
    expect(sessionStorage.getItem(CHAVE_RECARGA)).toBeTruthy();
  });

  it("o erro voltou logo depois da recarga: não entra em laço, mostra Saiu uma versão nova + Atualizar", () => {
    sessionStorage.setItem(CHAVE_RECARGA, String(Date.now()));
    render(<TelaDeErro error={chunk()} />);
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("Saiu uma versão nova da Zaeon");
    fireEvent.click(screen.getByRole("button", { name: "Atualizar" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("outro erro: aviso em português com Tentar de novo (reset) e Atualizar a página; não recarrega sozinha", () => {
    const reset = vi.fn();
    render(<ErroDaTela error={new TypeError("x is undefined")} reset={reset} />);
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("Algo deu errado nesta tela");
    expect(screen.queryByText("Atualizando a Zaeon…")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(reset).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Atualizar a página" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("outro erro fica registrado no console (para investigar); o de deploy não", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const e = Object.assign(new TypeError("x is undefined"), { digest: "abc123" });
    render(<TelaDeErro error={e} />);
    expect(log).toHaveBeenCalledWith("[TelaDeErro]", "abc123", e);
    log.mockClear();
    cleanup();
    render(<TelaDeErro error={chunk()} />);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("nada de texto em inglês da tela branca", () => {
    const { container } = render(<TelaDeErro error={new Error("boom")} />);
    expect(container.textContent).not.toMatch(/Application error|client-side exception/i);
  });
});
