// @vitest-environment jsdom
// #909 itens 5, 6 e 8: barra de Pessoas acima da legenda, card em edição/foco na frente dos vizinhos e legenda recolhível
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ mudar: vi.fn(), gerar: vi.fn(), cards: [] as any[], papel: "dono" }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "user" } } }) }));
vi.mock("./BlueprintEstudo", () => ({ default: () => null }));
vi.mock("./ConvitesBoard", () => ({ default: () => <button type="button">Pessoas</button> }));
vi.mock("./useBoardEstudos", () => ({
  useBoardEstudos: () => ({
    board: { id: "board", titulo: "Meus estudos", cards: mocks.cards, papel: mocks.papel, rev: 0 },
    compartilhados: [], presentes: [], cursores: {}, gerando: {},
    mudar: mocks.mudar, gerar: mocks.gerar, moverCursor: vi.fn(), abrir: vi.fn(), convidar: vi.fn(),
  }),
}));

import BoardEstudos from "./BoardEstudos";

afterEach(() => { cleanup(); mocks.mudar.mockClear(); mocks.gerar.mockReset(); mocks.cards = []; mocks.papel = "dono"; vi.restoreAllMocks(); });

const zDe = (el: HTMLElement) => Number(el.style.zIndex || 0);
const zClasse = (el: HTMLElement) => Number(el.className.match(/z-\[(\d+)\]/)?.[1] ?? 0);

describe("#909 item 5 · barra de ferramentas (Pessoas) acima da legenda", () => {
  it("a barra de cima tem z-index maior que a legenda do rodapé", () => {
    render(<BoardEstudos />);
    const barra = screen.getByRole("button", { name: "Pessoas" }).closest("div[class*='top-0']") as HTMLElement;
    const legenda = document.getElementById("board-legenda") as HTMLElement;
    expect(zClasse(barra)).toBeGreaterThan(zClasse(legenda));
  });
});

describe("#909 item 6 · card em edição ou em foco fica na frente dos vizinhos", () => {
  it("ao entrar em edição, o card sobe de z-index acima até de cards em nível mais fundo", () => {
    mocks.cards = [
      { id: "e1", tipo: "estudo", x: 500, y: 100, w: 380, titulo: "Estudo", num: 1 },
      { id: "p1", tipo: "percurso", x: 100, y: 100, w: 300, pai: "e1", titulo: "Passo 1", num: 1 },
      { id: "n1", tipo: "nota", x: 120, y: 120, w: 260, titulo: "Nota 1", num: 1 },
    ];
    const { container } = render(<BoardEstudos />);
    const notaEl = container.querySelector('[data-card="n1"]') as HTMLElement;
    const passoEl = container.querySelector('[data-card="p1"]') as HTMLElement;
    // antes: passo (nível 1) tem zIndex maior que nota solta (nível 0)
    expect(zDe(passoEl)).toBeGreaterThan(zDe(notaEl));

    // em foco pelo teclado: nota sobe na frente do passo
    fireEvent.focus(notaEl);
    expect(zDe(notaEl)).toBeGreaterThan(zDe(passoEl));

    // perdendo o foco: volta ao normal
    fireEvent.blur(notaEl);
    expect(zDe(passoEl)).toBeGreaterThan(zDe(notaEl));

    // em edição (duplo clique): nota sobe acima de todos os vizinhos
    fireEvent.doubleClick(notaEl);
    expect(screen.getByPlaceholderText("título")).toBeTruthy();
    expect(zDe(notaEl)).toBeGreaterThan(zDe(passoEl));
  });
});

describe("#909 item 8 · legenda recolhível no computador e margem embaixo no Ver tudo", () => {
  it("a legenda começa recolhida (sem lg:flex) e o botão ? funciona também no computador (sem lg:hidden)", () => {
    render(<BoardEstudos />);
    const legenda = document.getElementById("board-legenda") as HTMLElement;
    const botao = screen.getByRole("button", { name: "Legenda" });
    expect(botao.className).not.toContain("lg:hidden");
    expect(legenda.className).not.toMatch(/(^| )lg:flex( |$)/);
    expect(legenda.className).toMatch(/(^| )hidden( |$)/);

    fireEvent.click(botao);
    expect(legenda.className).toMatch(/(^| )flex( |$)/);
    fireEvent.click(botao);
    expect(legenda.className).toMatch(/(^| )hidden( |$)/);
  });

  it("Ver tudo deixa margem embaixo para nenhum card ficar coberto pela barra de zoom", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      left: 0, top: 0, width: 1000, height: 700, right: 1000, bottom: 700, x: 0, y: 0, toJSON: () => ({}),
    });
    mocks.cards = [
      { id: "n1", tipo: "nota", x: 0, y: 0, w: 260, titulo: "Topo", num: 1 },
      { id: "n2", tipo: "nota", x: 0, y: 1200, w: 260, titulo: "Fundo", num: 2 },
    ];
    const { container } = render(<BoardEstudos />);
    fireEvent.click(screen.getByRole("button", { name: "Ver tudo" }));
    const mundo = container.querySelector(".origin-top-left") as HTMLElement;
    const [, , y, z] = mundo.style.transform.match(/translate\(([-.\d]+)px, ([-.\d]+)px\) scale\(([-.\d]+)\)/)!.map(Number);
    // borda inferior do card mais baixo fica pelo menos 70 px acima do rodapé (700)
    expect(y! + (1200 + 150) * z!).toBeLessThanOrEqual(700 - 70);
  });
});

describe("#909 · artigos lidos na Resposta certeira sem citação conferida", () => {
  it("mostra os artigos com link, sem ✓ e separados das fontes conferidas", () => {
    mocks.cards = [{ id: "s1", tipo: "especulacao", x: 100, y: 100, w: 230, titulo: "Citações não conferidas", corpo: "A regressão linear estima uma reta.", num: 1,
      lidos: [{ titulo: "Linear regression in practice", url: "https://doi.org/10.1/x", ano: 2020 }] }];
    render(<BoardEstudos />);
    const bloco = document.querySelector("[data-lidos]") as HTMLElement;
    expect(bloco.textContent).toContain("Artigos lidos (citações não conferidas)");
    expect(bloco.textContent).not.toContain("✓");
    expect(screen.getByRole("link", { name: "Linear regression in practice" }).getAttribute("href")).toBe("https://doi.org/10.1/x");
  });
});
