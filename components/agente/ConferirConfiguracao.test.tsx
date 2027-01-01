// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ConferirConfiguracao from "./ConferirConfiguracao";

afterEach(cleanup);
const M = "# ─── Banco ───\n# Endereço do banco. OBRIGATÓRIA em produção.\nBANCO_URL=\nBANCO_POOL=10\n# ─── Voz ───\nVOZ_URL=";
const poe = (r: RegExp, v: string) => fireEvent.change(screen.getByLabelText(r), { target: { value: v } });
describe("conferência de configuração, na tela", () => {
  it("começa fechada e vazia; mostra o que falta, a obrigatória e o erro de digitação; valor colado é descartado", () => {
    const { container } = render(<ConferirConfiguracao />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    poe(/^Modelo do projeto/, M); expect(container.querySelector("[data-modelo]")!.textContent).toBe("Li 3 variáveis no modelo; 1 marcada como obrigatória."); expect(screen.queryByRole("status")).toBeNull();
    poe(/^Nomes que você já definiu/, "BANCO_POOL\nVOS_URL");
    expect(screen.getByRole("status").textContent).toBe("1 de 3 variáveis do modelo estão definidas. Falta 1 obrigatória."); expect(container.querySelector("[data-obrigatorias]")!.textContent).toBe("BANCO_URL (Banco): Endereço do banco. OBRIGATÓRIA em produção.");
    expect(container.querySelector("[data-desconhecidas] li")!.textContent).toBe("VOS_URL (seria VOZ_URL?)"); expect((container.querySelector("[data-opcionais]") as HTMLDetailsElement).open).toBe(false);
    const falso = "va" + "lor-de-prova"; poe(/^Nomes que você já definiu/, `BANCO_URL=${falso}\nVOZ_URL=x`);
    expect((screen.getByLabelText(/^Nomes que você já definiu/) as HTMLTextAreaElement).value).toBe("BANCO_URL\nVOZ_URL"); expect(screen.getByRole("alert").textContent).toMatch(/^Veio valor junto/); expect(container.innerHTML).not.toContain(falso);
    expect(screen.getByRole("status").textContent).toBe("2 de 3 variáveis do modelo estão definidas. Nenhuma obrigatória faltando.");
  });
});
