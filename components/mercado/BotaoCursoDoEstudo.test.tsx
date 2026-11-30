// @vitest-environment jsdom
/** Marketplace · o botão "transformar em curso": marketplace desligado → nenhum pedido à rede (nada de 404 no console). */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import BotaoCursoDoEstudo from "./BotaoCursoDoEstudo";

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ podeCriar: true, curso: null }) }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("<BotaoCursoDoEstudo />", () => {
  it("marketplace desligado → não pergunta nada ao servidor e não aparece", async () => {
    const { container } = render(<BotaoCursoDoEstudo pesquisaSlug="contas" ligado={false} />);
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.textContent).toBe("");
  });
  it("ligado → pergunta e mostra o botão pro autor", async () => {
    render(<BotaoCursoDoEstudo pesquisaSlug="contas" ligado />);
    await waitFor(() => expect(screen.getByText(/transformar em curso/)).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledWith("/api/mercado/cursos?pesquisa=contas");
  });
});
