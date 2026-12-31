// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen, renderHook, act } from "@testing-library/react";
import { SeletorModelo, SeloModelo, useModeloEscolhido } from "./SeletorModelo";
import { MODELOS_CHAT, CHAVE_MODELO } from "@/lib/chat/modelos";

afterEach(() => { cleanup(); localStorage.clear(); });

describe("SeletorModelo", () => {
  it("mostra símbolo + nome; abre a lista e troca", () => {
    const onChange = vi.fn();
    render(<SeletorModelo valor={MODELOS_CHAT[0]} onChange={onChange} />);
    const pilula = screen.getByRole("button", { name: /Claude Sonnet/ });
    expect(pilula.textContent).toContain("◆");
    fireEvent.click(pilula);
    const opcoes = screen.getAllByRole("option");
    const textos = opcoes.map((o) => o.textContent);
    expect(textos.some((t) => t?.includes("Claude Haiku"))).toBe(true);
    expect(textos.some((t) => t?.includes("Claude Opus"))).toBe(true);
    expect(textos.join(" ")).not.toMatch(/Gemini|Google/);
    expect(opcoes).toHaveLength(3);
    fireEvent.click(screen.getByText("Claude Opus"));
    expect(onChange).toHaveBeenCalledWith("claude-opus");
    expect(screen.queryAllByRole("option")).toHaveLength(0);
  });
  it("useModeloEscolhido lembra a escolha e troca id fora do catálogo (inclusive o Gemini guardado no aparelho) pelo padrão", () => {
    localStorage.setItem(CHAVE_MODELO, "gemini-3.5-flash");
    const { result } = renderHook(() => useModeloEscolhido());
    expect(result.current[0].id).toBe("claude-sonnet");
    act(() => result.current[1]("claude-haiku"));
    expect(result.current[0].id).toBe("claude-haiku");
    expect(localStorage.getItem(CHAVE_MODELO)).toBe("claude-haiku");
  });
  it("SeloModelo marca local; o modelo de fora é neutro (#873 PR 3: sem 'o Google falhou')", () => {
    const { container, rerender } = render(<SeloModelo nome="Qwen3 30B · local" />);
    expect(container.textContent).toContain("⬢");
    rerender(<SeloModelo nome="gpt-oss-120b" />);
    expect(container.textContent).toContain("✦");
    expect(container.innerHTML).not.toMatch(/Google falhou/);
  });
});
