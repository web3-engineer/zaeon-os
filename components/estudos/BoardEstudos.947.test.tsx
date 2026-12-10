// @vitest-environment jsdom
/** #947: o board não pisca vazio ao abrir — enquanto ele não chega, só o "Carregando o board…" (antes a grade vazia
 *  em 85% aparecia um instante antes dos cards ou do fórum) */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const m = vi.hoisted(() => ({ board: null as any, erro: null as string | null }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "user" } } }) }));
vi.mock("./BlueprintEstudo", () => ({ default: () => null }));
vi.mock("./ConvitesBoard", () => ({ default: () => <button>Compartilhar</button> }));
vi.mock("./useBoardEstudos", () => ({ useBoardEstudos: () => ({ board: m.board, erro: m.erro, compartilhados: [], presentes: [], cursores: {}, gerando: {}, mudar: vi.fn(), gerar: vi.fn(), moverCursor: vi.fn(), abrir: vi.fn(), convidar: vi.fn() }) }));
import BoardEstudos from "./BoardEstudos";

afterEach(() => { cleanup(); m.board = null; m.erro = null; });

describe("#947: board sem piscar", () => {
  it("carregando: só o aviso, sem a grade, o zoom nem o board vazio", () => {
    const { container } = render(<BoardEstudos />);
    expect(screen.getByRole("status").textContent).toBe("Carregando o board…");
    expect(container.querySelector("[data-board-raiz]")).toBeNull();
    expect(container.querySelector("[data-board-vazio]")).toBeNull();
  });

  it("o erro continua aparecendo no lugar do carregando", () => {
    m.erro = "Não foi possível abrir este board.";
    render(<BoardEstudos />);
    expect(screen.getByText("Não foi possível abrir este board.")).toBeTruthy();
    expect(screen.queryByText("Carregando o board…")).toBeNull();
  });

  it("o board chegou: a área do board aparece", () => {
    m.board = { id: "b1", titulo: "Meus estudos", cards: [{ id: "e1", tipo: "estudo", x: 0, y: 0, w: 380, titulo: "Fotossíntese", num: 1 }], papel: "dono", rev: 0 };
    const { container } = render(<BoardEstudos />);
    expect(container.querySelector("[data-board-raiz]")).toBeTruthy();
    expect(container.querySelector("[data-board-carregando]")).toBeNull();
  });
});
