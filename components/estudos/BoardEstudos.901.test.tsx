// @vitest-environment jsdom
// #901: número fixo, card novo, "Ver tudo", erro que fica, teclado, Pergunta com resposta, legenda e dica do card vazio
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ mudar: vi.fn(), gerar: vi.fn(), cards: [] as any[], papel: "dono" }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "user" } } }) }));
vi.mock("./BlueprintEstudo", () => ({ default: () => null }));
vi.mock("./ConvitesBoard", () => ({ default: () => <button>Pessoas</button> }));
vi.mock("./useBoardEstudos", () => ({ useBoardEstudos: () => ({ board: { id: "board", titulo: "Meus estudos", cards: mocks.cards, papel: mocks.papel, rev: 0 }, compartilhados: [], presentes: [], cursores: {}, gerando: {}, mudar: mocks.mudar, gerar: mocks.gerar, moverCursor: vi.fn(), abrir: vi.fn(), convidar: vi.fn() }) }));
import BoardEstudos from "./BoardEstudos";
afterEach(() => { cleanup(); mocks.mudar.mockClear(); mocks.gerar.mockReset(); mocks.cards = []; mocks.papel = "dono"; vi.useRealTimers(); vi.restoreAllMocks(); });

/** #919 item 2: "+ Criar" abre a lista (Estudo, Nota, Pergunta) */
const criarNoBoard = (nome: string) => { fireEvent.click(screen.getByRole("button", { name: "Criar" })); fireEvent.click(screen.getByRole("menuitem", { name: new RegExp(`^${nome}`) })); };

const nota = (id: string, extra: Record<string, unknown> = {}) => ({ id, tipo: "nota", x: 100, y: 200, w: 260, titulo: `Nota ${id}`, ...extra });

describe("01. número do card fixo", () => {
  it("conta por tipo e não renumera quando outro card é apagado", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.cards = [{ id: "e1", tipo: "estudo", x: 0, y: 0, w: 380, titulo: "Estudo", num: 1 }, nota("a", { num: 1 }), nota("b", { num: 2 })];
    render(<BoardEstudos />);
    expect(screen.getByText("ESTUDO · E-01")).toBeTruthy();
    expect(screen.getByText("NOTA · N-02")).toBeTruthy();
    // apaga a N-01: a outra continua N-02
    fireEvent.click(screen.getAllByRole("button", { name: "Apagar card" })[1]!);
    expect(screen.queryByText("NOTA · N-01")).toBeNull();
    expect(screen.getByText("NOTA · N-02")).toBeTruthy();
  });
  it("o card novo já sai com o próximo número do tipo", () => {
    mocks.cards = [nota("a", { num: 3 })];
    render(<BoardEstudos />);
    criarNoBoard("Nota");
    expect(mocks.mudar).toHaveBeenCalledWith([expect.objectContaining({ tipo: "nota", num: 4 })]);
  });
});

describe("01. apagar não renumera os cards antigos (revisão do #903)", () => {
  it("junto com o apagar, grava o número que os antigos do mesmo tipo mostram", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.cards = [nota("a"), nota("b"), nota("c")]; // antigos: sem num
    render(<BoardEstudos />);
    fireEvent.click(screen.getAllByRole("button", { name: "Apagar card" })[0]!);
    await act(async () => { vi.advanceTimersByTime(7000); });
    const ultima = mocks.mudar.mock.calls[mocks.mudar.mock.calls.length - 1]!;
    expect(ultima[1]).toEqual(["a"]);
    expect(ultima[0]).toEqual([expect.objectContaining({ id: "b", num: 2 }), expect.objectContaining({ id: "c", num: 3 })]);
  });
});

describe("02. card novo sem empilhar", () => {
  it("dois cliques em Nota não põem o segundo card em cima do primeiro", () => {
    mocks.cards = [];
    const { rerender } = render(<BoardEstudos />);
    criarNoBoard("Nota");
    const primeiro = mocks.mudar.mock.calls[0]![0][0];
    mocks.cards = [primeiro];
    rerender(<BoardEstudos />);
    criarNoBoard("Nota");
    const segundo = mocks.mudar.mock.calls[mocks.mudar.mock.calls.length - 1]![0][0];
    // os RETÂNGULOS não se encostam (revisão do #903: um deslocamento de 1 px passaria no teste antigo)
    const sobrepoe = segundo.x < primeiro.x + primeiro.w && primeiro.x < segundo.x + segundo.w && segundo.y < primeiro.y + 150 && primeiro.y < segundo.y + 150;
    expect(sobrepoe).toBe(false);
  });
});

describe("03. Ver tudo", () => {
  it("o botão traz os cards de volta para a tela depois de dar zoom", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 1000, height: 700, right: 1000, bottom: 700, x: 0, y: 0, toJSON: () => ({}) });
    mocks.cards = [nota("a", { x: 0, y: 0 }), nota("b", { x: 2000, y: 1500 })];
    const { container } = render(<BoardEstudos />);
    const mundo = container.querySelector(".origin-top-left") as HTMLElement;
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByRole("button", { name: "Aumentar zoom" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver tudo" }));
    const [, x, y, z] = mundo.style.transform.match(/translate\(([-.\d]+)px, ([-.\d]+)px\) scale\(([-.\d]+)\)/)!.map(Number);
    // os dois cantos (0,0) e (2260, 1500+altura) ficam dentro da tela de 1000 × 700
    for (const [bx, by] of [[0, 0], [2260, 1650]]) {
      expect(x! + bx! * z!).toBeGreaterThanOrEqual(0);
      expect(x! + bx! * z!).toBeLessThanOrEqual(1000);
      expect(y! + by! * z!).toBeGreaterThanOrEqual(0);
      expect(y! + by! * z!).toBeLessThanOrEqual(700);
    }
  });
});

describe("04. erro que não some sozinho", () => {
  it("o erro do Gerar percurso fica depois de 6 s, Tentar de novo repete o pedido e o ✕ fecha", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.gerar.mockResolvedValue("Sem conexão.");
    mocks.cards = [{ id: "e1", tipo: "estudo", x: 0, y: 0, w: 380, titulo: "Biologia", num: 1 }];
    render(<BoardEstudos />);
    fireEvent.click(screen.getByRole("button", { name: /Gerar percurso/ }));
    expect(await screen.findByText("Sem conexão.")).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(10000); });
    expect(screen.getByText("Sem conexão.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await act(async () => {});
    expect(mocks.gerar).toHaveBeenCalledTimes(2);
    expect(mocks.gerar).toHaveBeenLastCalledWith("e1", "percurso");
    fireEvent.click(screen.getByRole("button", { name: "Fechar aviso" }));
    expect(screen.queryByText("Sem conexão.")).toBeNull();
  });
});

describe("07. mover card pelo teclado", () => {
  it("setas movem 20; com Shift, 100; Enter abre a edição", () => {
    mocks.cards = [nota("a", { num: 1 })];
    render(<BoardEstudos />);
    const c = screen.getByRole("group", { name: "nota N-01: Nota a" });
    fireEvent.keyDown(c, { key: "ArrowRight" });
    expect(mocks.mudar).toHaveBeenLastCalledWith([expect.objectContaining({ id: "a", x: 120, y: 200 })]);
    fireEvent.keyDown(c, { key: "ArrowDown", shiftKey: true });
    expect(mocks.mudar).toHaveBeenLastCalledWith([expect.objectContaining({ id: "a", x: 100, y: 300 })]);
    fireEvent.keyDown(c, { key: "Enter" });
    expect(screen.getByPlaceholderText("título")).toBeTruthy();
  });
  it("quem só lê não move o card", () => {
    mocks.papel = "leitor";
    mocks.cards = [nota("a", { num: 1 })];
    render(<BoardEstudos />);
    const c = screen.getByRole("group", { name: "nota N-01: Nota a" });
    expect(c.getAttribute("tabindex")).toBeNull();
    fireEvent.keyDown(c, { key: "ArrowRight" });
    expect(mocks.mudar).not.toHaveBeenCalled();
  });
});

describe("09. dica do card vazio", () => {
  it("tem o texto do mouse e o do toque (o CSS mostra um ou outro)", () => {
    mocks.cards = [{ id: "n", tipo: "nota", x: 0, y: 0, w: 260 }];
    render(<BoardEstudos />);
    expect(screen.getByText("duplo clique para escrever").className).toContain("so-mouse");
    expect(screen.getByText("toque no lápis para escrever").className).toContain("so-toque");
    // e a regra que troca um pelo outro está na página (o jsdom não avalia @media; revisão do #903)
    const css = [...document.querySelectorAll("style")].map((s) => s.textContent ?? "").join("").split(/\s+/).join("");
    expect(css).toContain(".so-toque{display:none}");
    expect(css).toContain("@media(hover:none){.so-mouse{display:none}.so-toque{display:inline}}");
  });
});

describe("10. Pergunta com Resposta certeira", () => {
  it("o card de Pergunta ganha a Resposta certeira como ação principal e as ramificações", () => {
    mocks.gerar.mockResolvedValue(null);
    mocks.cards = [{ id: "q1", tipo: "pergunta", x: 0, y: 0, w: 260, titulo: "Regressão classifica?", num: 1 }];
    render(<BoardEstudos />);
    const resposta = screen.getByRole("button", { name: /Resposta certeira/ });
    expect(resposta.hasAttribute("data-principal")).toBe(true);
    // #919 item 4: as ramificações ficam no "⋯ Mais" do card selecionado
    expect(screen.queryByRole("button", { name: /\+ Especulação/ })).toBeNull();
    fireEvent.focus(document.querySelector("[data-card=\"q1\"]")!);
    fireEvent.click(screen.getByRole("button", { name: /Mais/ }));
    expect(screen.getByRole("button", { name: /\+ Especulação/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /\+ Nota/ })).toBeTruthy();
    fireEvent.click(resposta);
    expect(mocks.gerar).toHaveBeenCalledWith("q1", "resposta");
  });
});

describe("11. legenda", () => {
  it("tem a Pergunta e, no celular, abre e fecha pelo botão Legenda", () => {
    render(<BoardEstudos />);
    const legenda = document.getElementById("board-legenda")!;
    expect(legenda.textContent).toContain("Pergunta");
    const botao = screen.getByRole("button", { name: "Legenda" });
    expect(botao.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(botao);
    expect(botao.getAttribute("aria-expanded")).toBe("true");
    expect(legenda.className).toMatch(/(^| )flex( |$)/);
  });
});
