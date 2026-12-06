// @vitest-environment jsdom
/** #919 PR 2 (itens 9 e 14): o card da Resposta certeira mostra as etapas de verdade — ✓ as feitas, ▮ a atual. */
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ gerando: {} as Record<string, string>, progresso: {} as Record<string, unknown[]> }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "user" } } }) }));
vi.mock("./BlueprintEstudo", () => ({ default: () => null }));
vi.mock("./ConvitesBoard", () => ({ default: () => <button>Compartilhar</button> }));
vi.mock("./useBoardEstudos", () => ({ useBoardEstudos: () => ({
  board: { id: "board", titulo: "Meus estudos", cards: [{ id: "e1", tipo: "estudo", x: 600, y: 100, w: 380, titulo: "A fotossíntese produz oxigênio?", num: 1 }], papel: "dono", rev: 0 },
  compartilhados: [], presentes: [], cursores: {}, gerando: mocks.gerando, progresso: mocks.progresso,
  mudar: vi.fn(), gerar: vi.fn(), moverCursor: vi.fn(), abrir: vi.fn(), convidar: vi.fn(),
}) }));
import BoardEstudos from "./BoardEstudos";

afterEach(() => { cleanup(); mocks.gerando = {}; mocks.progresso = {}; });

describe("progresso da Resposta certeira no card (#919 PR 2)", () => {
  it("antes da 1ª etapa chegar, a frase de sempre", () => {
    mocks.gerando = { e1: "resposta" };
    render(<BoardEstudos />);
    expect(screen.getByText(/buscando na literatura e conferindo cada citação…/)).toBeTruthy();
  });

  it("com etapas: as feitas com ✓ e a atual com reticências", () => {
    mocks.gerando = { e1: "resposta" };
    mocks.progresso = { e1: [{ etapa: "planejar" }, { etapa: "buscar" }, { etapa: "ler", artigos: 4 }] };
    render(<BoardEstudos />);
    const lista = screen.getByRole("status", { name: "Progresso da Resposta certeira" });
    const itens = within(lista).getAllByRole("listitem").map((li) => li.textContent?.trim());
    expect(itens).toEqual(["✓ planejando a busca", "✓ buscando artigos", "▮ lendo 4 artigos…"]);
    expect(screen.queryByText(/buscando na literatura e conferindo/)).toBeNull();
  });

  it("Gerar percurso continua com a sua frase (sem etapas)", () => {
    mocks.gerando = { e1: "percurso" };
    mocks.progresso = { e1: [{ etapa: "planejar" }] };
    render(<BoardEstudos />);
    expect(screen.getByText(/o percursor está traçando o caminho…/)).toBeTruthy();
    expect(screen.queryByRole("status", { name: "Progresso da Resposta certeira" })).toBeNull();
  });
});
